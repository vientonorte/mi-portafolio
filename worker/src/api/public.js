import { json, strictAllowedOrigin } from '../lib/cors.js';
import { stripControl } from '../lib/sanitize.js';
import { timingSafeStringEqual } from '../lib/timing-safe.js';
import {
  checkBookingRateLimit,
  checkDiagnosticoRateLimit,
  checkLeadsRateLimit,
} from '../lib/antibot.js';
import { readJsonBody } from '../lib/read-json-body.js';
import { getCases, getCompany, getServices } from '../data/catalog.js';
import { SKILLS_CATALOG, getSkill, getSkills } from '../data/skills.js';
import { listRecords, newId, nowIso, prependRecord, updateRecord } from '../lib/store.js';
import { notifyInbox, notifyVisitor } from '../lib/notify.js';
import {
  ga4MpConfigured,
  queueGa4MpEvent,
  mpLeadType,
  mpPackageId,
  mpOrigin,
  SERVER_LEAD_EVENT,
  SERVER_LEAD_CHANNEL_AGENTS,
} from '../lib/ga4-mp.js';
import { buildKickoffBookingConfirmation, escapeHtml } from '../lib/email-templates.js';

const MAX_NAME = 120;
const MAX_EMAIL = 254;
const MAX_MESSAGE = 4000;
const MAX_TEXT = 2000;

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= MAX_EMAIL;
}

/**
 * H1 · `eventId` de Google Calendar: id de la API (base32hex, minúsculas a-v y
 * 0-9, 5 a 200 caracteres), opcionalmente con sufijo de instancia recurrente
 * (`_YYYYMMDD` o `_YYYYMMDDTHHMMSSZ`) y/o el sufijo `@google.com` del iCalUID.
 * Todo lo demás se rechaza con 400 antes de tocar KV o mandar correo.
 */
export const BOOKING_EVENT_ID_RE = /^[a-v0-9]{5,200}(?:_\d{8}(?:T\d{6}Z)?)?(?:@google\.com)?$/;

export function isValidBookingEventId(value) {
  return typeof value === 'string' && BOOKING_EVENT_ID_RE.test(value);
}

/**
 * H1 · htmlLink solo se acepta si es https, sin credenciales en la URL y de un
 * host de Google Calendar (o el host de la agenda pública configurada en
 * CALENDAR_BOOKING_URL). Si no cumple, se devuelve '' y el código usa la URL
 * de agenda del servidor.
 */
const CALENDAR_LINK_HOSTS = new Set(['calendar.google.com', 'calendar.app.google']);

export function safeCalendarLink(raw, env = {}) {
  if (typeof raw !== 'string' || !raw) return '';
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
    return '';
  }
  const host = parsed.hostname.toLowerCase();
  const allowed = new Set(CALENDAR_LINK_HOSTS);
  try {
    if (env.CALENDAR_BOOKING_URL) allowed.add(new URL(env.CALENDAR_BOOKING_URL).hostname);
  } catch {
    /* CALENDAR_BOOKING_URL inválida → solo hosts por defecto */
  }
  const isGoogleCalendarPath = host === 'www.google.com' && parsed.pathname.startsWith('/calendar/');
  if (!allowed.has(host) && !isGoogleCalendarPath) return '';
  return parsed.toString();
}

function calendarUrl(env) {
  return (
    env.CALENDAR_BOOKING_URL ||
    env.A11Y_FREE_SCHEDULE_URL ||
    'https://vientonorte.io/servicios/#consultoria-ux'
  );
}

/**
 * `eventId` solo lo envía el puente Calendar → Worker (Apps Script) cuando el
 * evento ya está confirmado en Google Calendar — a diferencia del registro de
 * click desde el front (sin `eventId`, ver `recordBookingIntent`).
 *
 * H1: es la única forma que tiene el Worker de verificar que el booking es
 * real, así que falla CERRADO: sin VN_BOOKING_WEBHOOK_KEY configurado se
 * rechaza todo request con `eventId` (y por lo tanto no sale confirmación).
 *
 * El aviso de clave ausente solo sale si el request intenta usar el puente
 * (cabecera `X-VN-BOOKING-KEY` o, más abajo, un `eventId`). Un booking
 * público normal no genera ese log.
 */
export function isTrustedBookingWebhook(request, env) {
  const expected = env.VN_BOOKING_WEBHOOK_KEY;
  if (!expected) {
    console.warn(
      '[booking] VN_BOOKING_WEBHOOK_KEY no configurado: se rechaza el webhook con eventId (falla cerrado).'
    );
    return false;
  }
  const header = request.headers.get('X-VN-BOOKING-KEY') || '';
  return timingSafeStringEqual(header, expected);
}

/**
 * Reconoce el puente por la clave de cabecera, antes de leer el body.
 * Sin clave configurada o sin cabecera no hay atajo: aplica Origin estricto
 * y el límite público. No registra el aviso de clave ausente.
 */
export function hasTrustedBookingWebhookKey(request, env) {
  const expected = env.VN_BOOKING_WEBHOOK_KEY;
  if (!expected) return false;
  const header = request.headers.get('X-VN-BOOKING-KEY') || '';
  if (!header) return false;
  return timingSafeStringEqual(header, expected);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function tooManyRequests(rate, cors) {
  return json(
    { ok: false, error: 'Demasiados envíos. Intenta de nuevo en unos minutos.' },
    429,
    { ...cors, 'Retry-After': String(rate.retryAfter) }
  );
}

export function handleHealth(env, cors) {
  return json(
    {
      ok: true,
      service: 'vientonorte-api',
      time: nowIso(),
      kv: Boolean(env.ADMIN_KV),
      ga4Mp: ga4MpConfigured(env),
    },
    200,
    cors
  );
}

export function handleGetServices(cors) {
  return json({ ok: true, services: getServices() }, 200, cors);
}

export function handleGetCases(cors) {
  return json({ ok: true, cases: getCases() }, 200, cors);
}

export function handleGetCompany(cors) {
  return json({ ok: true, company: getCompany() }, 200, cors);
}

export async function handleGetSkills(env, cors, kind) {
  const fromKv = env.ADMIN_KV ? await listRecords(env, 'skills') : [];
  const skills = fromKv.length ? fromKv : getSkills(kind);
  return json(
    {
      ok: true,
      source: fromKv.length ? 'kv' : 'catalog',
      hosted: SKILLS_CATALOG.hosted,
      metodo_ro: SKILLS_CATALOG.metodo_ro,
      skills,
    },
    200,
    cors
  );
}

export function handleGetSkill(id, cors) {
  const skill = getSkill(id);
  if (!skill) return json({ ok: false, error: 'skill no encontrada' }, 404, cors);
  return json({ ok: true, skill, metodo_ro: SKILLS_CATALOG.metodo_ro }, 200, cors);
}

export async function persistLead(env, fields) {
  const record = {
    id: newId('lead'),
    createdAt: nowIso(),
    updatedAt: nowIso(),
    status: 'nuevo',
    name: fields.name,
    email: fields.email,
    message: fields.message,
    intent: fields.intent || '',
    source: fields.source || 'form',
    language: fields.language || 'es',
    channel: fields.channel || 'api',
    utm_source: fields.utm_source || '',
    utm_medium: fields.utm_medium || '',
    utm_campaign: fields.utm_campaign || '',
    landing_path: fields.landing_path || '',
  };
  await prependRecord(env, 'leads', record);
  return record;
}

async function upsertLeadFromBooking(env, booking) {
  const email = typeof booking.email === 'string' ? booking.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) return null;
  const leads = await listRecords(env, 'leads');
  const existing = leads.find(
    (item) =>
      item.email === email &&
      (item.eventId === booking.eventId || item.source === 'calendar')
  );
  const message = [
    booking.startAt ? `Cita: ${booking.startAt}` : null,
    booking.phone ? `Tel: ${booking.phone}` : null,
    booking.website ? `Sitio a revisar: ${booking.website}` : null,
    booking.notes || null,
    'Siguiente: informe WCAG de un flujo → walkthrough en la cita.',
  ]
    .filter(Boolean)
    .join('\n');
  if (existing) {
    return updateRecord(env, 'leads', existing.id, {
      name: booking.name || existing.name,
      phone: booking.phone || existing.phone,
      website: booking.website || existing.website,
      startAt: booking.startAt || existing.startAt,
      eventId: booking.eventId || existing.eventId,
      message,
      updatedAt: nowIso(),
    });
  }
  return persistLead(env, {
    name: booking.name || email,
    email,
    message,
    intent: booking.intent || 'radar-free',
    source: 'calendar',
    language: 'es',
    channel: 'calendar',
  }).then(async (lead) => {
    await updateRecord(env, 'leads', lead.id, {
      phone: booking.phone || '',
      website: booking.website || '',
      startAt: booking.startAt || '',
      eventId: booking.eventId || '',
    });
    return lead;
  });
}

export async function handleCreateLead(request, env, cors, { persistOnly = false, ctx } = {}) {
  // H3 · Origin obligatorio y dentro de ALLOWED_ORIGIN (lista exacta). Sin Origin, o con uno
  // ajeno, 403 sin tocar KV ni GA4 MP. La respuesta no lleva cabeceras CORS.
  if (!strictAllowedOrigin(request, env)) {
    return json({ ok: false, error: 'Origen no permitido' }, 403);
  }
  // H3 · rate limit por IP (LEADS_RATE_LIMIT / LEADS_RATE_WINDOW_SEC). Antes de leer el body,
  // para que un 429 nunca persista un lead ni mande evento de conversión.
  const rate = await checkLeadsRateLimit(env, request);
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
  if (!isPlainObject(body)) {
    return json({ ok: false, error: 'JSON inválido' }, 400, cors);
  }

  if (body._gotcha) return json({ ok: true }, 200, cors);

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, MAX_NAME) : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, MAX_MESSAGE) : '';
  // A6 · intent sin CR/LF ni caracteres de control.
  const intent = typeof body.intent === 'string' ? stripControl(body.intent).slice(0, 80) : '';
  const source = typeof body.source === 'string' ? body.source.trim().slice(0, 40) : 'api';
  const language = body.language === 'en' ? 'en' : 'es';

  if (name.length < 2) return json({ ok: false, error: 'Nombre inválido' }, 400, cors);
  if (!isValidEmail(email)) return json({ ok: false, error: 'Email inválido' }, 400, cors);
  if (message.length < 10) return json({ ok: false, error: 'Mensaje demasiado corto' }, 400, cors);
  if (body.consent !== true && !persistOnly) {
    return json({ ok: false, error: 'Se requiere consentimiento de contacto' }, 400, cors);
  }

  const record = await persistLead(env, {
    name,
    email,
    message,
    intent,
    source,
    language,
    channel: 'leads',
  });

  // H2 · MP solo con `consent_analytics === true` (la API de agentes no lo manda → no hay MP).
  queueGa4MpEvent(env, ctx, body, {
    // Mismo evento de respaldo que el formulario web (`lead_server`), con channel propio:
    // un lead de la herramienta de agentes no puede contar como conversión de Ads.
    eventName: SERVER_LEAD_EVENT,
    params: {
      lead_type: mpLeadType(intent, 'form'),
      channel: SERVER_LEAD_CHANNEL_AGENTS,
      package_id: mpPackageId(body.packageId),
    },
  });

  return json({ ok: true, lead: { id: record.id, status: record.status } }, 201, cors);
}

export async function handleCreateBooking(request, env, cors, ctx) {
  // El puente autenticado se reconoce por la clave antes de leer el body y no
  // consume el cupo público. eventId sin clave válida no evita el límite.
  if (!hasTrustedBookingWebhookKey(request, env)) {
    const rate = await checkBookingRateLimit(env, request);
    if (rate.limited) return tooManyRequests(rate, cors);
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return json({ ok: false, error: parsed.error }, parsed.status, cors);
  }
  const body = parsed.body;
  if (!isPlainObject(body)) {
    return json({ ok: false, error: 'JSON inválido' }, 400, cors);
  }

  const nameRaw =
    typeof body.name === 'string' ? stripControl(body.name).slice(0, MAX_NAME) : '';
  const emailRaw = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, MAX_TEXT) : '';
  const intent = typeof body.intent === 'string' ? body.intent.trim().slice(0, 80) : 'kickoff';
  const origin = typeof body.origin === 'string' ? stripControl(body.origin).slice(0, 80) : '';
  const packageId =
    typeof body.packageId === 'string'
      ? body.packageId.trim().slice(0, 40)
      : typeof body.package_id === 'string'
        ? body.package_id.trim().slice(0, 40)
        : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
  const website = typeof body.website === 'string' ? body.website.trim().slice(0, 400) : '';
  const startAt = typeof body.startAt === 'string' ? stripControl(body.startAt).slice(0, 40) : '';

  // H1 · eventId estricto: si viene (cualquier valor no vacío), debe tener el
  // formato de Google Calendar. Si no, 400 sin tocar KV ni mandar correo.
  const hasEventId = body.eventId !== undefined && body.eventId !== null && body.eventId !== '';
  if (hasEventId && !isValidBookingEventId(body.eventId)) {
    return json({ ok: false, error: 'eventId inválido' }, 400, cors);
  }
  const eventId = hasEventId ? body.eventId : '';

  if (eventId && !isTrustedBookingWebhook(request, env)) {
    return json({ ok: false, error: 'No autorizado' }, 401, cors);
  }

  // Solo un booking real (eventId válido + webhook autenticado) puede traer
  // htmlLink; aun así, solo https de Google Calendar.
  const htmlLink = eventId ? safeCalendarLink(body.htmlLink, env) : '';

  const name = nameRaw.length >= 2 ? nameRaw : 'Agenda abierta';
  const email = isValidEmail(emailRaw) ? emailRaw : '';
  const url = calendarUrl(env);

  if (eventId) {
    const existing = await listRecords(env, 'bookings');
    const dup = existing.find((item) => item.eventId === eventId);
    if (dup) {
      const merged = {
        phone: phone || dup.phone || '',
        website: website || dup.website || '',
        startAt: startAt || dup.startAt || '',
        notes: notes || dup.notes || '',
        name: nameRaw.length >= 2 ? name : dup.name,
        email: email || dup.email || '',
        calendarUrl: htmlLink || dup.calendarUrl || url,
        updatedAt: nowIso(),
      };
      const updated = await updateRecord(env, 'bookings', dup.id, merged);
      await upsertLeadFromBooking(env, { ...dup, ...merged, intent, origin });
      queueGa4MpEvent(env, ctx, body, {
        eventName: 'book_call',
        params: {
          origin: mpOrigin(origin),
          intent: mpLeadType(intent, 'kickoff'),
          package_id: mpPackageId(packageId),
        },
      });
      // El puente de Calendar (Apps Script) no lee el body: solo hace POST.
      // La respuesta pública del duplicado queda alineada con el alta: id,
      // status y calendarUrl. El registro guardado sí conserva el merge.
      return json(
        {
          ok: true,
          booking: {
            id: updated.id,
            status: updated.status,
            calendarUrl: updated.calendarUrl,
          },
          deduped: true,
        },
        200,
        cors
      );
    }
  }

  const record = {
    id: newId('book'),
    createdAt: nowIso(),
    updatedAt: nowIso(),
    status: email ? 'pendiente' : 'abierto',
    name,
    email,
    phone,
    website,
    notes,
    intent,
    origin,
    startAt,
    eventId,
    calendarUrl: htmlLink || url,
  };
  await prependRecord(env, 'bookings', record);
  await upsertLeadFromBooking(env, record);
  // H2 · book_call también exige consent_analytics === true (fail-closed). H4 · sin bloquear.
  queueGa4MpEvent(env, ctx, body, {
    eventName: 'book_call',
    params: {
      origin: mpOrigin(origin),
      intent: mpLeadType(intent, 'kickoff'),
      package_id: mpPackageId(packageId),
    },
  });

  const subject = email
    ? `VN · agenda · ${name}${startAt ? ` · ${startAt}` : ''}`
    : `VN · alguien abrió la agenda${origin ? ` · ${origin}` : ''}`;
  const text = [
    'Registro automático de agenda · vientonorte.io',
    '',
    `Nombre: ${name}`,
    `Email: ${email || '(aún no)'}`,
    phone ? `Tel: ${phone}` : null,
    website ? `Sitio: ${website}` : null,
    startAt ? `Slot: ${startAt}` : null,
    origin ? `Origen: ${origin}` : null,
    intent ? `Intent: ${intent}` : null,
    notes ? `Notas: ${notes}` : null,
    htmlLink || url,
    '',
    `Admin: https://vientonorte.io/#/admin`,
  ]
    .filter(Boolean)
    .join('\n');

  const mailed = await notifyInbox(env, {
    subject,
    text,
    replyTo: email || undefined,
    replyName: name,
  });

  // H1 · la confirmación solo va al lead de un booking real (eventId válido +
  // webhook autenticado). Un click del front (sin eventId) nunca manda correo
  // a la dirección que venga en el request.
  if (email && eventId) {
    const isKickoffFunnel = origin === 'ads-a11y-landing';
    const visitorEmail = isKickoffFunnel
      ? buildKickoffBookingConfirmation({
          safeName: name,
          startAt,
          calendarUrl: htmlLink || url,
        })
      : {
          subject: 'Tu cita con Viento Norte está registrada',
          text: [
            `Hola ${name},`,
            '',
            'Quedó registrada tu agenda con Viento Norte.',
            startAt ? `Horario: ${startAt}` : 'Te confirmamos el horario en Google Calendar.',
            website ? `Sitio a revisar: ${website}` : null,
            '',
            'En la cita recorremos el informe WCAG del flujo que nos pasaste.',
            htmlLink || url,
            '',
            '— Viento Norte · vientonorte.io',
          ]
            .filter(Boolean)
            .join('\n'),
          html: `<p>Hola ${escapeHtml(name)},</p><p>Quedó registrada tu agenda con Viento Norte.</p>${
            startAt ? `<p>Horario: ${escapeHtml(startAt)}</p>` : ''
          }<p><a href="${escapeHtml(htmlLink || url)}">Abrir Calendar</a></p><p>— Viento Norte</p>`,
        };
    await notifyVisitor(env, {
      to: email,
      name,
      subject: visitorEmail.subject,
      text: visitorEmail.text,
      html: visitorEmail.html,
    });
  }

  return json(
    {
      ok: true,
      booking: { id: record.id, status: record.status, calendarUrl: record.calendarUrl },
      emailed: mailed.ok,
    },
    201,
    cors
  );
}

export async function handleCreateDiagnostico(request, env, cors) {
  const rate = await checkDiagnosticoRateLimit(env, request);
  if (rate.limited) return tooManyRequests(rate, cors);

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return json({ ok: false, error: parsed.error }, parsed.status, cors);
  }
  const body = parsed.body;
  if (!isPlainObject(body)) {
    return json({ ok: false, error: 'JSON inválido' }, 400, cors);
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, MAX_NAME) : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const company = typeof body.company === 'string' ? body.company.trim().slice(0, MAX_NAME) : '';
  const url = typeof body.url === 'string' ? body.url.trim().slice(0, 400) : '';
  const friction = typeof body.friction === 'string' ? body.friction.trim().slice(0, MAX_TEXT) : '';

  if (name.length < 2) return json({ ok: false, error: 'Nombre inválido' }, 400, cors);
  if (!isValidEmail(email)) return json({ ok: false, error: 'Email inválido' }, 400, cors);
  if (friction.length < 10) {
    return json({ ok: false, error: 'Describe la fricción (mín. 10 caracteres)' }, 400, cors);
  }

  const summary = {
    es: `Diagnóstico recibido. Eje sugerido: ${suggestAxis(friction)}. Próximo paso: call de 30 min para cerrar alcance (Radar / Marco / Ops).`,
    en: `Diagnostic received. Suggested axis: ${suggestAxis(friction)}. Next step: 30-min call to lock scope (Radar / Marco / Ops).`,
  };

  const record = {
    id: newId('dx'),
    createdAt: nowIso(),
    updatedAt: nowIso(),
    status: 'nuevo',
    name,
    email,
    company,
    url,
    friction,
    response: summary,
  };
  await prependRecord(env, 'diagnosticos', record);

  return json(
    {
      ok: true,
      diagnostico: { id: record.id, status: record.status, response: summary },
    },
    201,
    cors
  );
}

function suggestAxis(text) {
  const t = text.toLowerCase();
  if (/token|design system|componente|wcag|a11y|handoff/.test(t)) return 'design-systems';
  if (/dato|analytics|ia|ai|research|métrica|metric/.test(t)) return 'research-ai';
  return 'interfaces';
}
