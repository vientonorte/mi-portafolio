/**
 * Fintoc · cobro en modo prueba (Sprint integración Fintoc).
 *
 * - POST /api/pay/link     (solo admin, Origin estricto): crea un Payment Link de prueba en Fintoc
 *                           (POST https://api.fintoc.com/v1/payment_links) con Idempotency-Key.
 * - POST /api/pay/webhook  (Fintoc): verifica `Fintoc-Signature`, deduplica y aplica el evento.
 * - GET  /api/pay/status   (público, mínimo, con rate limit): estado por referencia opaca.
 * - GET  /api/admin/pay/records (solo admin, Origin estricto): registro de pagos.
 *
 * Modelo en KV (sin bindings nuevos):
 * - pay:link:<linkId>  registro del link (created / failed / expired + eventos).
 * - pay:ref:<ref>      índice referencia → linkId.
 * - pay:paid:<linkId>  marca write-once del pago. Si existe, el estado es «paid» y ningún
 *                      evento posterior (failed/expired) lo cambia, aunque llegue en paralelo.
 * - pay:evt:<eventId>  dedupe de eventos (TTL 30 días).
 * KV no es atómico: la precedencia de pay:paid al leer y la Idempotency-Key en Fintoc cubren
 * la carrera de webhooks concurrentes y de creaciones repetidas con la misma referencia.
 *
 * Reglas:
 * - Solo modo prueba: la llave debe empezar por `sk_test_`; cualquier otra se rechaza (503).
 * - Secretos solo desde env: FINTOC_SECRET_KEY, FINTOC_WEBHOOK_SECRET. Nunca en el código ni en logs.
 * - El monto es un parámetro (entero CLP); no hay precios fijos en el código.
 * - No se envía ningún correo: solo se genera un borrador de plantilla.
 * Docs: https://docs.fintoc.com/guides/payments/payment-links · https://docs.fintoc.com/docs/webhooks-validating
 *       https://docs.fintoc.com/reference/idempotent-requests
 */
import { json, strictAllowedOrigin } from '../lib/cors.js';
import { requireAdmin } from '../lib/require-admin.js';
import { verifyFintocSignature } from '../lib/fintoc-signature.js';
// El status usa solo un KV dedicado de límites; el webhook no tiene rate limit propio.
import { checkPayStatusRateLimit } from '../lib/antibot.js';
import { payLedgerStub } from '../lib/pay-ledger.js';
import { readPaymentsMode } from '../lib/payments-mode.js';

const MP_EXTERNAL_REFERENCE_RE = /^[a-f0-9]{32}$/;
import {
  FINTOC_TIMEOUT_MS,
  credentialedFetch,
  isRedirectStatus,
  isTimeoutError,
} from '../lib/outbound.js';

const FINTOC_PAYMENT_LINKS_URL = 'https://api.fintoc.com/v1/payment_links';
const LINK_PREFIX = 'pay:link:';
export const MAX_LIST_RECORDS = 1000;
export const MAX_LIST_PAGES = 20;
const BULK_GET_SIZE = 100;

/** Lee claves en lotes de 100 con get(keys[], { type: 'json' }). Devuelve los valores en el orden pedido. */
async function bulkGetJson(env, keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += BULK_GET_SIZE) {
    const batch = keys.slice(i, i + BULK_GET_SIZE);
    const res = await env.ADMIN_KV.get(batch, { type: 'json' });
    for (const k of batch) out.push(res instanceof Map ? res.get(k) ?? null : res?.[k] ?? null);
  }
  return out;
}
const REF_PREFIX = 'pay:ref:';
const PAID_PREFIX = 'pay:paid:';
const EVENT_PREFIX = 'pay:evt:';
export const MAX_WEBHOOK_BYTES = 64 * 1024;
const EVENT_TTL_SEC = 60 * 60 * 24 * 30;
export const REFERENCE_RE = /^[A-Za-z0-9_-]{16,64}$/;
const LINK_ID_RE = /^[A-Za-z0-9_]{1,128}$/;
// Productos que este webhook procesa. Agregar 'aruma' cuando tenga cobros.
export const KNOWN_PAY_PRODUCTS = ['vn'];
export const MAX_EXPIRES_AFTER_SEC = 30 * 24 * 60 * 60;
const DEFAULT_RETURN_BASE = 'https://vientonorte.io';
const NOINDEX = { 'X-Robots-Tag': 'noindex, nofollow' };

export function isTestSecretKey(key) {
  return typeof key === 'string' && key.startsWith('sk_test_') && key.length > 'sk_test_'.length;
}

/** Referencia opaca generada en el servidor: 128 bits, 32 caracteres hex. */
export function randomRef() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Clave de idempotencia para Fintoc, derivada solo de la referencia. */
export function idempotencyKeyFor(reference) {
  return `vn-pay-link:${reference}`;
}

export function returnUrlFor(env, reference) {
  const base = (env.PAY_RETURN_BASE || DEFAULT_RETURN_BASE).replace(/\/+$/, '');
  return `${base}/pago/recibido/?ref=${encodeURIComponent(reference)}`;
}

async function readJson(env, key) {
  const raw = await env.ADMIN_KV.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeJson(env, key, value, opts) {
  await env.ADMIN_KV.put(key, JSON.stringify(value), opts);
}

/** Estado efectivo: la marca write-once de pago manda sobre el estado guardado en el registro. */
async function effectiveRecord(env, rec, now = Date.now()) {
  if (!rec) return null;
  const paid = await readJson(env, PAID_PREFIX + rec.linkId);
  if (paid) return { ...rec, status: 'paid', paidAt: paid.at };
  // El vencimiento del link se evalúa al leer: si expires_at ya pasó, se muestra «expired».
  const exp = rec.expiresAt ? Date.parse(rec.expiresAt) : NaN;
  if (Number.isFinite(exp) && exp <= now) return { ...rec, status: 'expired' };
  return rec;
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
    failed: 'Pago no completado',
    expired: 'Link vencido',
    created: 'Link creado',
  }[record.status] || 'Estado del pago';
  const lines = ['Hola,', '', `${estado} para la referencia ${record.reference}.`];
  if (record.returnUrl) lines.push(`Puedes revisar el estado aquí: ${record.returnUrl}`);
  lines.push('Este es un borrador generado en modo de prueba: no se envía automáticamente.', '', 'Viento Norte');
  return {
    subject: `${estado} · ${record.product === 'aruma' ? 'Arüma' : 'Viento Norte'} · ref ${record.reference}`,
    text: lines.join('\n'),
    draft: true,
    sent: false,
  };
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
    returnUrl: rec.returnUrl,
    mode: rec.mode,
    status: rec.status,
  };
}

export async function handleCreatePaymentLink(request, env, cors, deps = {}) {
  // Origin exacto de ALLOWED_ORIGIN (sin comodín localhost): acción con cookie admin.
  if (!strictAllowedOrigin(request, env)) return json({ ok: false, error: 'forbidden_origin' }, 403, cors);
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
  // Referencia generada en el servidor. Solo se acepta una del cliente para reintentar
  // una creación ya hecha, y debe tener 16+ caracteres opacos.
  const reference = body?.reference ?? randomRef();
  const description = typeof body?.description === 'string' ? body.description.slice(0, 140) : undefined;
  const expiresAfter = body?.expiresAfterSeconds;

  if (!Number.isInteger(amount) || amount <= 0 || amount > 100000000) {
    return json({ ok: false, error: 'invalid_amount' }, 400, cors);
  }
  if (currency !== 'CLP') return json({ ok: false, error: 'unsupported_currency' }, 400, cors);
  // F5: misma lista que el webhook; un producto no habilitado no crea links que el webhook ignoraría.
  if (typeof product !== 'string' || !KNOWN_PAY_PRODUCTS.includes(product)) {
    return json({ ok: false, error: 'product_not_enabled' }, 400, cors);
  }
  if (typeof reference !== 'string' || !REFERENCE_RE.test(reference)) {
    return json({ ok: false, error: 'invalid_reference' }, 400, cors);
  }
  if (expiresAfter !== undefined && (!Number.isInteger(expiresAfter) || expiresAfter < 60 || expiresAfter > MAX_EXPIRES_AFTER_SEC)) {
    return json({ ok: false, error: 'invalid_expires_after_seconds' }, 400, cors);
  }

  const existing = await readJson(env, REF_PREFIX + reference);
  if (existing?.linkId) {
    const rec = await effectiveRecord(env, await readJson(env, LINK_PREFIX + existing.linkId));
    if (rec) {
      // Misma referencia con otro monto, producto o moneda: no se devuelve el link anterior.
      if (rec.amount !== amount || rec.product !== product || rec.currency !== currency) {
        return json({ ok: false, error: 'reference_conflict' }, 409, cors);
      }
      // Un link vencido no se devuelve para reusar: hay que crear uno con otra referencia.
      if (rec.status === 'expired') {
        return json({ ok: false, error: 'reference_expired' }, 409, cors);
      }
      return json({ ok: true, reused: true, link: publicLink(rec) }, 200, cors);
    }
  }

  // La API de Payment Links no tiene campo de URL de retorno (docs: payment-links-create).
  // La URL de estado queda en el registro, en la respuesta y en el borrador de correo.
  const returnUrl = returnUrlFor(env, reference);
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
    // redirect manual + timeout 8 s: la llave no sigue un 3xx y la petición no queda colgada.
    // Si vence el timeout, se devuelve la misma referencia para reintentar con la misma Idempotency-Key.
    res = await credentialedFetch(
      fetchImpl,
      FINTOC_PAYMENT_LINKS_URL,
      {
        method: 'POST',
        headers: {
          Authorization: env.FINTOC_SECRET_KEY,
          'Content-Type': 'application/json',
          // Dos creaciones con la misma referencia (carrera o reintento) devuelven el mismo link.
          'Idempotency-Key': idempotencyKeyFor(reference),
        },
        body: JSON.stringify(payload),
      },
      FINTOC_TIMEOUT_MS
    );
  } catch (err) {
    const error = isTimeoutError(err) ? 'fintoc_timeout' : 'fintoc_unreachable';
    return json({ ok: false, error, reference }, 502, cors);
  }
  // 3xx: error controlado; no se lee Location ni se reenvía la llave a otro destino.
  if (isRedirectStatus(res.status)) {
    return json({ ok: false, error: 'fintoc_error', status: res.status, reference }, 502, cors);
  }
  if (!res.ok) {
    let errBody = null;
    try {
      errBody = await res.json();
    } catch (err) {
      if (isTimeoutError(err)) {
        return json({ ok: false, error: 'fintoc_timeout', reference }, 502, cors);
      }
    }
    const code = errBody?.error?.code ?? errBody?.code;
    if ((res.status === 400 && code === 'invalid_idempotent_request') || (res.status === 503 && code === 'idempotency_unavailable')) {
      return json({ ok: false, error: 'reference_conflict_or_in_progress' }, 409, cors);
    }
    return json({ ok: false, error: 'fintoc_error', status: res.status, reference }, 502, cors);
  }
  let link = null;
  try {
    link = await res.json();
  } catch (err) {
    if (isTimeoutError(err)) {
      return json({ ok: false, error: 'fintoc_timeout', reference }, 502, cors);
    }
  }
  if (!link?.id || !link?.url || !LINK_ID_RE.test(link.id)) {
    return json({ ok: false, error: 'fintoc_bad_response' }, 502, cors);
  }
  if (link.mode && link.mode !== 'test') {
    return json({ ok: false, error: 'non_test_mode_rejected' }, 502, cors);
  }

  const now = new Date().toISOString();
  const record = {
    linkId: link.id,
    reference,
    product,
    amount,
    currency,
    url: link.url,
    returnUrl,
    // Respaldo: si Fintoc no devuelve expires_at y se pidió expiresAfterSeconds, creación + ese plazo.
    expiresAt:
      typeof link.expires_at === 'string'
        ? link.expires_at
        : expiresAfter !== undefined
          ? new Date(Date.parse(now) + expiresAfter * 1000).toISOString()
          : null,
    mode: 'test',
    status: 'created',
    createdAt: now,
    updatedAt: now,
    events: [],
  };
  // Con Idempotency-Key, una creación repetida recibe el mismo link.id: no queda un segundo registro.
  const prev = await readJson(env, LINK_PREFIX + link.id);
  if (!prev) await writeJson(env, LINK_PREFIX + link.id, record);
  await writeJson(env, REF_PREFIX + reference, { linkId: link.id });
  const out = await effectiveRecord(env, prev ?? record);
  return json({ ok: true, ...(prev ? { reused: true } : {}), link: publicLink(out) }, prev ? 200 : 201, cors);
}

/**
 * Id del link en el evento, si viene. El Payment Intent documentado no lo trae
 * (docs: payment-intents-object), pero se usa si aparece.
 * @returns {{ id: string | null, ambiguous: boolean }}
 */
function eventLinkId(event) {
  const d = event?.data ?? {};
  const pi = d?.payment_resource?.payment_intent ?? {};
  const candidates = [d.payment_link, d.payment_link_id, pi.payment_link, pi.payment_link_id, d?.payment_resource?.payment_link];
  const ids = [...new Set(candidates.map((c) => (c && typeof c === 'object' ? c.id : c)).filter((c) => typeof c === 'string'))];
  if (ids.length > 1) return { id: null, ambiguous: true };
  return { id: ids.length === 1 && LINK_ID_RE.test(ids[0]) ? ids[0] : null, ambiguous: false };
}

/** Campos del evento. En payment_intent.* data es el Payment Intent. */
function eventFields(event) {
  const d = event?.data ?? {};
  const pi = d?.payment_resource?.payment_intent;
  const src = pi ?? d;
  const meta = src?.metadata && Object.keys(src.metadata).length ? src.metadata : d?.metadata ?? {};
  return {
    amount: src?.amount,
    currency: src?.currency,
    reference: meta?.reference,
    product: meta?.product,
    mode: src?.mode ?? d?.mode ?? event?.mode,
  };
}

async function recordByReference(env, reference) {
  if (typeof reference !== 'string' || !REFERENCE_RE.test(reference)) return null;
  const idx = await readJson(env, REF_PREFIX + reference);
  return idx?.linkId ? readJson(env, LINK_PREFIX + idx.linkId) : null;
}

/**
 * Ubica el cobro:
 * - con id de link: por ese id; si la referencia apunta a otro cobro, ambiguo.
 * - sin id de link: por metadata.reference (referencia de servidor, 128 bits).
 * @returns {Promise<{ rec: object | null, via: 'link' | 'reference' | null, ambiguous: boolean }>}
 */
async function resolveRecord(env, event, f) {
  const link = eventLinkId(event);
  if (link.ambiguous) return { rec: null, via: null, ambiguous: true };
  const byRef = await recordByReference(env, f.reference);
  if (link.id) {
    const byLink = await readJson(env, LINK_PREFIX + link.id);
    if (byLink && byRef && byRef.linkId !== byLink.linkId) return { rec: null, via: null, ambiguous: true };
    return { rec: byLink, via: byLink ? 'link' : null, ambiguous: false };
  }
  return { rec: byRef, via: byRef ? 'reference' : null, ambiguous: false };
}

// checkout_session.expired no se mapea: la sesión documentada no trae un campo que la una al link,
// y la metadata de la sesión no es la del link. El vencimiento se evalúa por expires_at al leer.
const STATUS_BY_EVENT = {
  'payment_intent.succeeded': 'paid',
  'payment_intent.failed': 'failed',
};

/**
 * Coincidencia exacta con el registro guardado: referencia, producto, monto y moneda.
 * Por referencia (sin id de link) el producto y el modo test son obligatorios.
 */
export function matchesRecord(rec, f, { requireAmount, via = 'link' }) {
  if (f.reference !== rec.reference) return false;
  if (via === 'reference') {
    if (f.product !== rec.product) return false;
    if (f.mode !== 'test') return false;
  } else if (f.product !== undefined && f.product !== rec.product) {
    return false;
  }
  if (requireAmount || via === 'reference') {
    if (!Number.isInteger(f.amount) || f.amount !== rec.amount) return false;
    if (typeof f.currency !== 'string' || f.currency.toUpperCase() !== rec.currency) return false;
  }
  return true;
}

export async function handleFintocWebhook(request, env, deps = {}) {
  if (!env.FINTOC_WEBHOOK_SECRET || !env.ADMIN_KV) {
    return json({ ok: false, error: 'webhook_not_configured' }, 503);
  }
  // Rechazo temprano por Content-Length y medición en bytes reales.
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > MAX_WEBHOOK_BYTES) {
    return json({ ok: false, error: 'payload_too_large' }, 413);
  }
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_WEBHOOK_BYTES) return json({ ok: false, error: 'payload_too_large' }, 413);
  const raw = new TextDecoder().decode(buf);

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
  if (!event?.id || typeof event.id !== 'string' || event.id.length > 128 || !event?.type) {
    return json({ ok: false, error: 'invalid_event' }, 400);
  }
  const f = eventFields(event);
  // Solo modo prueba en este sprint.
  if (f.mode !== undefined && f.mode !== 'test') return json({ ok: true, ignored: 'non_test_mode' }, 200);

  if (await env.ADMIN_KV.get(EVENT_PREFIX + event.id)) {
    return json({ ok: true, duplicate: true }, 200);
  }

  const next = STATUS_BY_EVENT[event.type];
  // Tipos que no manejamos: 200 sin procesar y sin marcar el evento.
  if (!next) return json({ ok: true, ignored: 'unhandled_type' }, 200);
  let matched = false;
  let mismatch = false;
  const link = eventLinkId(event);
  // Filtro previo al 503: solo eventos de un producto nuestro pueden pedir reintento.
  // Sin metadata.product, o con un producto fuera de la lista, se ignora con 200 y sin escribir nada.
  if (typeof f.product !== 'string' || !KNOWN_PAY_PRODUCTS.includes(f.product)) {
    return json({ ok: true, ignored: 'not_ours' }, 200);
  }
  const found = await resolveRecord(env, event, f);
  const rec = found.rec;
  if (found.ambiguous) mismatch = true;
  if (!rec && !found.ambiguous) {
    // Sin id de link y con referencia de formato inválido: no puede ser un cobro nuestro, 200 sin escribir.
    if (!link.id && (typeof f.reference !== 'string' || !REFERENCE_RE.test(f.reference))) {
      return json({ ok: true, ignored: 'not_ours' }, 200);
    }
    // Registro no encontrado (p. ej. KV todavía no lo muestra): no se marca pay:evt y se pide
    // reintento a Fintoc con un no-2xx. Log mínimo: tipo y vía, sin referencia ni monto.
    console.warn(JSON.stringify({ evt: 'pay_webhook_record_not_found', type: event.type, via: link.id ? 'link' : 'reference' }));
    return json({ ok: false, error: 'record_not_found', retry: true }, 503);
  }
  if (rec) {
    const ok = matchesRecord(rec, f, { requireAmount: next === 'paid', via: found.via });
    const at = new Date().toISOString();
    if (!ok) {
      mismatch = true;
      rec.events = [...(rec.events || []), { id: event.id, type: event.type, mismatch: true }].slice(-20);
      rec.updatedAt = at;
      await writeJson(env, LINK_PREFIX + rec.linkId, rec);
    } else if (next === 'paid') {
      matched = true;
      // Write-once: la primera marca de pago queda; las siguientes no la reescriben.
      if (!(await env.ADMIN_KV.get(PAID_PREFIX + rec.linkId))) {
        await writeJson(env, PAID_PREFIX + rec.linkId, { eventId: event.id, at });
      }
      rec.events = [...(rec.events || []), { id: event.id, type: event.type }].slice(-20);
      rec.updatedAt = at;
      await writeJson(env, LINK_PREFIX + rec.linkId, rec);
    } else {
      matched = true;
      // failed solo cambia el registro; si existe pay:paid, el estado leído sigue «paid».
      rec.status = next;
      rec.events = [...(rec.events || []), { id: event.id, type: event.type }].slice(-20);
      rec.updatedAt = at;
      await writeJson(env, LINK_PREFIX + rec.linkId, rec);
    }
  }
  await env.ADMIN_KV.put(EVENT_PREFIX + event.id, '1', { expirationTtl: EVENT_TTL_SEC });
  return json({ ok: true, received: true, matched, ...(mismatch ? { mismatch: true } : {}) }, 200);
}

export async function handlePaymentStatus(request, env, cors, url) {
  const headers = { ...cors, ...NOINDEX };
  const rl = await checkPayStatusRateLimit(env, request);
  if (rl.limited) {
    return json({ ok: false, error: 'rate_limited' }, 429, { ...headers, 'Retry-After': String(rl.retryAfter) });
  }
  const reference = url.searchParams.get('ref') || '';
  if (MP_EXTERNAL_REFERENCE_RE.test(reference)) {
    try {
      const stub = payLedgerStub(env);
      const order = stub ? await stub.getOrderByReference({ externalReference: reference }) : null;
      if (order) {
        return json({ ok: true, status: order.status, product: 'vn', mode: readPaymentsMode(env, request) }, 200, headers);
      }
    } catch {
      /* PayLedger ausente: se sigue con el registro Fintoc. */
    }
  }
  if (!REFERENCE_RE.test(reference) || !env.ADMIN_KV) {
    return json({ ok: false, error: 'not_found' }, 404, headers);
  }
  const idx = await readJson(env, REF_PREFIX + reference);
  const rec = idx?.linkId ? await effectiveRecord(env, await readJson(env, LINK_PREFIX + idx.linkId)) : null;
  if (!rec) return json({ ok: false, error: 'not_found' }, 404, headers);
  return json({ ok: true, status: rec.status, product: rec.product, mode: rec.mode }, 200, headers);
}

export async function handleListPaymentRecords(request, env, cors) {
  if (!strictAllowedOrigin(request, env)) return json({ ok: false, error: 'forbidden_origin' }, 403, cors);
  const auth = await requireAdmin(request, env, cors);
  if (auth.error) return auth.error;
  if (!env.ADMIN_KV) return json({ ok: true, records: [], truncated: false }, 200, cors);
  // Pagina con el cursor de KV hasta agotar las claves, el tope de registros o el tope de páginas.
  const names = [];
  let cursor;
  let truncated = false;
  let pages = 0;
  for (;;) {
    const page = await env.ADMIN_KV.list({ prefix: LINK_PREFIX, ...(cursor ? { cursor } : {}) });
    pages += 1;
    for (const k of page.keys ?? []) names.push(k.name);
    const more = page.list_complete === false && Boolean(page.cursor);
    if (names.length >= MAX_LIST_RECORDS) {
      truncated = more || names.length > MAX_LIST_RECORDS;
      names.length = Math.min(names.length, MAX_LIST_RECORDS);
      break;
    }
    if (!more) break;
    if (pages >= MAX_LIST_PAGES) {
      truncated = true;
      break;
    }
    cursor = page.cursor;
  }
  // Lecturas en lote (hasta 100 claves por llamada) para no pasar el límite de operaciones KV
  // por invocación: 1000 registros = 10 lotes de pay:link + 10 de pay:paid + páginas de list.
  const linkValues = await bulkGetJson(env, names);
  const paidValues = await bulkGetJson(env, names.map((k) => PAID_PREFIX + k.slice(LINK_PREFIX.length)));
  const now = Date.now();
  const records = [];
  names.forEach((k, i) => {
    const raw = linkValues[i];
    if (!raw || typeof raw !== 'object') return;
    let rec = raw;
    const paid = paidValues[i];
    if (paid) {
      rec = { ...rec, status: 'paid', paidAt: paid.at };
    } else {
      const exp = rec.expiresAt ? Date.parse(rec.expiresAt) : NaN;
      if (Number.isFinite(exp) && exp <= now) rec = { ...rec, status: 'expired' };
    }
    records.push({
      ...publicLink(rec),
      createdAt: rec.createdAt,
      paidAt: rec.paidAt ?? null,
      mismatches: (rec.events || []).filter((e) => e.mismatch).length,
      draft: buildConfirmationDraft(rec),
    });
  });
  return json({ ok: true, records, truncated }, 200, cors);
}
