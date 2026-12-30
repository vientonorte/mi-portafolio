import { json } from './lib/cors.js';
import { persistLead } from './api/public.js';
import { buildAdminEmail, buildVisitorConfirmation } from './lib/email-templates.js';
import {
  queueGa4MpEvent,
  mpLeadType,
  mpPackageId,
  SERVER_LEAD_EVENT,
  SERVER_LEAD_CHANNEL_CONTACT,
} from './lib/ga4-mp.js';
import { checkContactRateLimit, checkFillTime } from './lib/antibot.js';
import { readJsonBody } from './lib/read-json-body.js';
import { stripControl } from './lib/sanitize.js';

const MAX_NAME = 120;
const MAX_EMAIL = 254;
const MAX_MESSAGE = 4000;
const MAX_UTM = 100;
const MAX_LANDING_PATH = 200;
const UTM_UNSAFE = /[^A-Za-z0-9._~-]/g;
const PATH_UNSAFE = /[^A-Za-z0-9/._~#-]/g;

/**
 * utm_source / utm_medium / utm_campaign: trim, allowlist [A-Za-z0-9._~-], clip a 100.
 * Un valor con '@' (email) se descarta entero para no guardar PII. Vacío → ''.
 */
export function cleanUtm(raw) {
  if (typeof raw !== 'string') return '';
  const v = raw.trim();
  if (!v || v.includes('@')) return '';
  return v.replace(UTM_UNSAFE, '').slice(0, MAX_UTM);
}

/**
 * landing_path: trim, debe empezar con '/', sin query string,
 * allowlist [A-Za-z0-9/._~#-], clip a 200. Lo demás → ''.
 */
export function cleanLandingPath(raw) {
  if (typeof raw !== 'string') return '';
  const v = raw.trim().split('?')[0];
  if (!v.startsWith('/')) return '';
  return v.replace(PATH_UNSAFE, '').slice(0, MAX_LANDING_PATH);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= MAX_EMAIL;
}

async function sendViaCloudflareEmail(env, message) {
  await env.EMAIL.send(message);
  return { ok: true };
}

async function deliverEmail(env, message) {
  if (env.EMAIL) {
    try {
      await sendViaCloudflareEmail(env, message);
      return { ok: true, channel: 'cloudflare' };
    } catch (err) {
      console.warn('[contact] cloudflare email failed:', err?.message || err);
    }
  }
  return { ok: false };
}

async function sendContactEmail(env, payload) {
  if (!payload.inbox) {
    console.error("[contact] CONTACT_INBOX secret missing; email skipped, lead kept in KV");
    return { ok: false };
  }
  const adminMessage = {
    to: payload.inbox,
    from: { email: payload.fromEmail, name: payload.fromName },
    replyTo: { email: payload.safeEmail, name: payload.safeName },
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  };

  // Solo Cloudflare Email (binding EMAIL). FormSubmit salió (QA 13-oct: fallaba siempre y
  // sumaba ~10 s de latencia a cada envío). Sin binding o si falla: el lead igual queda en KV
  // y la respuesta lleva emailed:false.
  const sent = await deliverEmail(env, adminMessage);
  if (sent.ok) return { ok: true, channel: sent.channel };

  console.warn('[contact] cloudflare email unavailable; lead kept in KV only');
  return { ok: false, error: env.EMAIL ? 'email_failed' : 'email_not_configured' };
}

async function sendVisitorConfirmation(env, payload) {
  const confirmation = buildVisitorConfirmation({
    safeName: payload.safeName,
    publicFromEmail: payload.fromEmail,
    language: payload.language,
  });

  const message = {
    to: payload.safeEmail,
    from: { email: payload.fromEmail, name: payload.fromName },
    replyTo: { email: payload.fromEmail, name: payload.fromName },
    subject: confirmation.subject,
    text: confirmation.text,
    html: confirmation.html,
  };

  const sent = await deliverEmail(env, message);
  if (!sent.ok) {
    console.warn('[contact] visitor confirmation skipped (email sending unavailable)');
  }
}

export async function handleContact(request, env, cors, ctx) {
  // H2 · rate limit por IP antes de leer el body (cuenta también honeypot e
  // inválidos). Límite/ventana: CONTACT_RATE_LIMIT / CONTACT_RATE_WINDOW_SEC.
  const rate = await checkContactRateLimit(env, request);
  if (rate.limited) {
    return json(
      { ok: false, error: 'Demasiados envíos. Intenta de nuevo en unos minutos.' },
      429,
      { ...cors, 'Retry-After': String(rate.retryAfter) }
    );
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return json({ ok: false, error: parsed.error }, parsed.status, cors);
  }
  const body = parsed.body;

  const {
    name,
    email,
    message,
    _gotcha,
    source,
    intent,
    consent,
    language,
    utm_source,
    utm_medium,
    utm_campaign,
    landing_path,
    formStartedAt,
  } = body && typeof body === 'object' ? body : {};
  // H2 · honeypot: se descarta en silencio con la MISMA forma que un envío
  // real (sin correo, sin KV de leads, sin GA4) para no darle pistas al bot.
  if (_gotcha) {
    return json({ ok: true, leadId: `lead_${crypto.randomUUID()}`, emailed: true }, 200, cors);
  }

  // H2 · tiempo mínimo de llenado (formStartedAt del frontend, epoch ms).
  if (checkFillTime(formStartedAt, env) !== 'ok') {
    return json({ ok: false, error: 'No se pudo enviar el mensaje. Intenta de nuevo.' }, 400, cors);
  }

  // A6 · name se limpia de caracteres de control ANTES de validar el largo.
  const cleanName = typeof name === 'string' ? stripControl(name) : '';
  if (cleanName.length < 2) {
    return json({ ok: false, error: 'Nombre inválido' }, 400, cors);
  }
  if (!email || !isValidEmail(String(email).trim())) {
    return json({ ok: false, error: 'Email inválido' }, 400, cors);
  }
  if (!message || typeof message !== 'string' || message.trim().length < 10) {
    return json({ ok: false, error: 'Mensaje demasiado corto' }, 400, cors);
  }
  if (consent !== true) {
    return json({ ok: false, error: 'Se requiere consentimiento de contacto' }, 400, cors);
  }

  const safeName = cleanName.slice(0, MAX_NAME);
  const safeEmail = String(email).trim().toLowerCase();
  const safeMessage = message.trim().slice(0, MAX_MESSAGE);
  // A6 · intent y source sin CR/LF ni control: van al asunto y al cuerpo del aviso.
  const safeIntent = typeof intent === 'string' ? stripControl(intent).slice(0, 80) : '';
  const safeSource = typeof source === 'string' ? stripControl(source).slice(0, 40) : 'form';
  const safeLanguage = language === 'en' ? 'en' : 'es';
  const attribution = {
    utm_source: cleanUtm(utm_source),
    utm_medium: cleanUtm(utm_medium),
    utm_campaign: cleanUtm(utm_campaign),
    landing_path: cleanLandingPath(landing_path),
  };

  const inbox = env.CONTACT_INBOX || "";
  const fromEmail = env.CONTACT_FROM || 'contacto@vientonorte.cl';
  const fromName = env.CONTACT_FROM_NAME || 'Viento Norte';
  const subject = safeIntent
    ? `VN · ${safeIntent} · ${safeName}`
    : `VN · mensaje de ${safeName}`;

  const { text, html } = buildAdminEmail({
    safeName,
    safeEmail,
    safeMessage,
    intent: safeIntent,
    source: safeSource,
    subject,
    attribution,
  });

  let stored = null;
  try {
    stored = await persistLead(env, {
      name: safeName,
      email: safeEmail,
      message: safeMessage,
      intent: safeIntent,
      source: safeSource,
      language: safeLanguage,
      channel: 'contact',
      ...attribution,
    });
  } catch (err) {
    console.warn('[contact] persist lead failed:', err?.message || err);
  }

  const sent = await sendContactEmail(env, {
    inbox,
    fromEmail,
    fromName,
    safeName,
    safeEmail,
    safeMessage,
    subject,
    text,
    html,
  });

  if (!sent.ok && !stored) {
    return json({ ok: false, error: 'No se pudo enviar el mensaje.' }, 502, cors);
  }

  if (sent.ok) {
    await sendVisitorConfirmation(env, {
      safeName,
      safeEmail,
      fromEmail,
      fromName,
      language: safeLanguage,
    });
  }

  if (stored || sent.ok) {
    // H2 · solo con consentimiento de analítica (`consent_analytics === true`), fail-closed.
    // H1 · lead_type y package_id por allowlist. H4 · no bloquea la respuesta.
    queueGa4MpEvent(env, ctx, body, {
      // Renombrado de 'generate_lead' (dedupe con el dataLayer del navegador). Sin PII.
      eventName: SERVER_LEAD_EVENT,
      params: {
        lead_type: mpLeadType(safeIntent, 'contact'),
        channel: SERVER_LEAD_CHANNEL_CONTACT,
        package_id: mpPackageId(body.packageId),
        utm_source: attribution.utm_source,
        utm_medium: attribution.utm_medium,
        utm_campaign: attribution.utm_campaign,
        landing_path: attribution.landing_path,
      },
    });
  }

  return json({ ok: true, leadId: stored?.id || null, emailed: Boolean(sent.ok) }, 200, cors);
}