/**
 * Fintoc · cobro en modo prueba (Sprint integración Fintoc).
 *
 * - POST /api/pay/link     (solo admin): crea un Payment Link de prueba en Fintoc
 *                           (POST https://api.fintoc.com/v1/payment_links) y guarda el registro.
 * - POST /api/pay/webhook  (Fintoc): verifica `Fintoc-Signature`, es idempotente y actualiza el registro.
 * - GET  /api/pay/status   (público, mínimo): estado de un cobro por referencia opaca.
 * - GET  /api/admin/pay/records (solo admin): registro de pagos.
 *
 * Reglas:
 * - Solo modo prueba: la llave debe empezar por `sk_test_`; cualquier otra se rechaza (503).
 * - Secretos solo desde env: FINTOC_SECRET_KEY, FINTOC_WEBHOOK_SECRET. Nunca en el código ni en logs.
 * - El monto es un parámetro (entero CLP); no hay precios fijos en el código.
 * - No se envía ningún correo: solo se genera un borrador de plantilla.
 * Docs: https://docs.fintoc.com/guides/payments/payment-links · https://docs.fintoc.com/docs/webhooks-validating
 */
import { json } from '../lib/cors.js';
import { requireAdmin } from '../lib/require-admin.js';
import { verifyFintocSignature } from '../lib/fintoc-signature.js';

const FINTOC_PAYMENT_LINKS_URL = 'https://api.fintoc.com/v1/payment_links';
const LINK_PREFIX = 'pay:link:';
const REF_PREFIX = 'pay:ref:';
const EVENT_PREFIX = 'pay:evt:';
const MAX_BODY_BYTES = 64 * 1024;
const EVENT_TTL_SEC = 60 * 60 * 24 * 30;
const REFERENCE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const PRODUCT_RE = /^(vn|aruma)$/;

export function isTestSecretKey(key) {
  return typeof key === 'string' && key.startsWith('sk_test_') && key.length > 'sk_test_'.length;
}

function randomRef() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readJson(env, key) {
  if (!env.ADMIN_KV) return null;
  const raw = await env.ADMIN_KV.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeJson(env, key, value, opts) {
  if (!env.ADMIN_KV) return;
  await env.ADMIN_KV.put(key, JSON.stringify(value), opts);
}

function missingConfig(env) {
  const missing = [];
  if (!isTestSecretKey(env.FINTOC_SECRET_KEY)) missing.push('FINTOC_SECRET_KEY');
  if (!env.ADMIN_KV) missing.push('ADMIN_KV');
  return missing;
}

/**
 * Borrador de correo de confirmación (no se envía). Plantilla con marcadores.
 */
export function buildConfirmationDraft(record) {
  const estado = {
    paid: 'Pago recibido',
    pending: 'Pago pendiente',
    failed: 'Pago no completado',
    expired: 'Link vencido',
    created: 'Link creado',
  }[record.status] || 'Estado del pago';
  return {
    subject: `${estado} · ${record.product === 'aruma' ? 'Arüma' : 'Viento Norte'} · ref ${record.reference}`,
    text: [
      'Hola,',
      '',
      `${estado} para la referencia ${record.reference}.`,
      'Este es un borrador generado en modo de prueba: no se envía automáticamente.',
      '',
      'Viento Norte',
    ].join('\n'),
    draft: true,
    sent: false,
  };
}

export async function handleCreatePaymentLink(request, env, cors, deps = {}) {
  const auth = await requireAdmin(request, env, cors);
  if (auth.error) return auth.error;

  const missing = missingConfig(env);
  if (missing.length) {
    return json({ ok: false, error: 'payments_not_configured', missing }, 503, cors);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400, cors);
  }
  const amount = body?.amount;
  const currency = body?.currency ?? 'CLP';
  const product = body?.product ?? 'vn';
  const reference = body?.reference ?? randomRef();
  const description = typeof body?.description === 'string' ? body.description.slice(0, 140) : undefined;
  const expiresAfter = body?.expiresAfterSeconds;

  if (!Number.isInteger(amount) || amount <= 0 || amount > 100000000) {
    return json({ ok: false, error: 'invalid_amount' }, 400, cors);
  }
  if (currency !== 'CLP') return json({ ok: false, error: 'unsupported_currency' }, 400, cors);
  if (!PRODUCT_RE.test(product)) return json({ ok: false, error: 'invalid_product' }, 400, cors);
  if (typeof reference !== 'string' || !REFERENCE_RE.test(reference)) {
    return json({ ok: false, error: 'invalid_reference' }, 400, cors);
  }
  if (expiresAfter !== undefined && (!Number.isInteger(expiresAfter) || expiresAfter < 60)) {
    return json({ ok: false, error: 'invalid_expires_after_seconds' }, 400, cors);
  }

  const existing = await readJson(env, REF_PREFIX + reference);
  if (existing) {
    const rec = await readJson(env, LINK_PREFIX + existing.linkId);
    return json({ ok: true, reused: true, link: publicLink(rec) }, 200, cors);
  }

  const payload = {
    amount,
    currency,
    max_completed_sessions: 1,
    metadata: { reference, product },
  };
  if (description) payload.checkout = { description };
  if (expiresAfter !== undefined) payload.expires_after_seconds = expiresAfter;

  const fetchImpl = deps.fetch ?? fetch;
  let res;
  try {
    res = await fetchImpl(FINTOC_PAYMENT_LINKS_URL, {
      method: 'POST',
      headers: { Authorization: env.FINTOC_SECRET_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    return json({ ok: false, error: 'fintoc_unreachable' }, 502, cors);
  }
  if (!res.ok) {
    return json({ ok: false, error: 'fintoc_error', status: res.status }, 502, cors);
  }
  const link = await res.json().catch(() => null);
  if (!link?.id || !link?.url) return json({ ok: false, error: 'fintoc_bad_response' }, 502, cors);
  if (link.mode && link.mode !== 'test') {
    return json({ ok: false, error: 'non_test_mode_rejected' }, 502, cors);
  }

  const record = {
    linkId: link.id,
    reference,
    product,
    amount,
    currency,
    url: link.url,
    mode: 'test',
    status: 'created',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };
  await writeJson(env, LINK_PREFIX + link.id, record);
  await writeJson(env, REF_PREFIX + reference, { linkId: link.id });
  return json({ ok: true, link: publicLink(record) }, 201, cors);
}

function publicLink(rec) {
  if (!rec) return null;
  return {
    linkId: rec.linkId,
    reference: rec.reference,
    product: rec.product,
    amount: rec.amount,
    currency: rec.currency,
    url: rec.url,
    mode: rec.mode,
    status: rec.status,
  };
}

const STATUS_BY_EVENT = {
  'payment_intent.succeeded': 'paid',
  'payment_intent.failed': 'failed',
  'checkout_session.expired': 'expired',
};

function eventReference(event) {
  const d = event?.data ?? {};
  return d?.metadata?.reference ?? d?.payment_resource?.payment_intent?.metadata?.reference ?? null;
}

function eventLinkId(event) {
  const d = event?.data ?? {};
  return d?.payment_link ?? d?.payment_link_id ?? d?.payment_resource?.payment_link ?? null;
}

async function findRecord(env, event) {
  const linkId = eventLinkId(event);
  if (typeof linkId === 'string') {
    const rec = await readJson(env, LINK_PREFIX + linkId);
    if (rec) return rec;
  }
  const ref = eventReference(event);
  if (typeof ref === 'string' && REFERENCE_RE.test(ref)) {
    const idx = await readJson(env, REF_PREFIX + ref);
    if (idx?.linkId) return readJson(env, LINK_PREFIX + idx.linkId);
  }
  return null;
}

export async function handleFintocWebhook(request, env, deps = {}) {
  if (!env.FINTOC_WEBHOOK_SECRET || !env.ADMIN_KV) {
    return json({ ok: false, error: 'webhook_not_configured' }, 503);
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ ok: false, error: 'payload_too_large' }, 413);

  const verdict = await verifyFintocSignature(
    raw,
    request.headers.get('Fintoc-Signature'),
    env.FINTOC_WEBHOOK_SECRET,
    { now: deps.now }
  );
  if (!verdict.ok) return json({ ok: false, error: 'invalid_signature' }, 400);

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }
  if (!event?.id || typeof event.id !== 'string' || !event?.type) {
    return json({ ok: false, error: 'invalid_event' }, 400);
  }
  // Solo modo prueba en este sprint.
  const mode = event?.data?.mode ?? event?.mode;
  if (mode && mode !== 'test') return json({ ok: true, ignored: 'non_test_mode' }, 200);

  if (await env.ADMIN_KV.get(EVENT_PREFIX + event.id)) {
    return json({ ok: true, duplicate: true }, 200);
  }

  const nextStatus = STATUS_BY_EVENT[event.type];
  let matched = false;
  if (nextStatus) {
    const rec = await findRecord(env, event);
    if (rec) {
      matched = true;
      // Un pago confirmado no retrocede por un evento posterior de fallo o vencimiento.
      if (!(rec.status === 'paid' && nextStatus !== 'paid')) {
        rec.status = nextStatus;
      }
      rec.updatedAt = new Date().toISOString();
      rec.events = [...(rec.events || []), { id: event.id, type: event.type }].slice(-20);
      if (nextStatus === 'paid') rec.paidAt = rec.updatedAt;
      await writeJson(env, LINK_PREFIX + rec.linkId, rec);
    }
  }
  await env.ADMIN_KV.put(EVENT_PREFIX + event.id, '1', { expirationTtl: EVENT_TTL_SEC });
  return json({ ok: true, received: true, matched }, 200);
}

export async function handlePaymentStatus(request, env, cors, url) {
  const reference = url.searchParams.get('ref') || '';
  if (!REFERENCE_RE.test(reference) || reference.length < 8) {
    return json({ ok: false, error: 'not_found' }, 404, cors);
  }
  const idx = await readJson(env, REF_PREFIX + reference);
  const rec = idx?.linkId ? await readJson(env, LINK_PREFIX + idx.linkId) : null;
  if (!rec) return json({ ok: false, error: 'not_found' }, 404, cors);
  return json({ ok: true, status: rec.status, product: rec.product, mode: rec.mode }, 200, cors);
}

export async function handleListPaymentRecords(request, env, cors) {
  const auth = await requireAdmin(request, env, cors);
  if (auth.error) return auth.error;
  if (!env.ADMIN_KV) return json({ ok: true, records: [] }, 200, cors);
  const list = await env.ADMIN_KV.list({ prefix: LINK_PREFIX });
  const records = [];
  for (const k of list.keys.slice(0, 200)) {
    const rec = await readJson(env, k.name);
    if (rec) records.push({ ...publicLink(rec), createdAt: rec.createdAt, paidAt: rec.paidAt ?? null, draft: buildConfirmationDraft(rec) });
  }
  return json({ ok: true, records }, 200, cors);
}
