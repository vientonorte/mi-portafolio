import { json } from '../lib/cors.js';
import { checkDemoHeatRateLimit, persistDemoHeatEvents } from '../lib/antibot.js';
import { readJsonBody } from '../lib/read-json-body.js';
import { requireAdmin } from '../lib/require-admin.js';
import {
  HEAT_PATHS,
  canonicalHeatPath,
  emptyBucket,
  heatKey,
  isHeatPath,
  normalizeEvent,
} from '../lib/demo-heat.js';

const MAX_BATCH = 40;

async function readBucket(env, pathId) {
  if (!env.ADMIN_KV) return emptyBucket();
  const raw = await env.ADMIN_KV.get(heatKey(pathId));
  if (!raw) return emptyBucket();
  try {
    const parsed = JSON.parse(raw);
    return {
      ...emptyBucket(),
      ...parsed,
      counts: { ...emptyBucket().counts, ...(parsed.counts || {}) },
      grid: Array.isArray(parsed.grid) ? parsed.grid : emptyBucket().grid,
      hits: Array.isArray(parsed.hits) ? parsed.hits : [],
    };
  } catch {
    return emptyBucket();
  }
}

export async function handleDemoHeatIngest(request, env, cors, ctx) {
  const rate = await checkDemoHeatRateLimit(env, request);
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
  const body = parsed.body && typeof parsed.body === 'object' ? parsed.body : {};

  const rawPathId = typeof body.pathId === 'string' ? body.pathId.trim() : '';
  if (!isHeatPath(rawPathId)) {
    return json({ ok: false, error: 'pathId inválido' }, 400, cors);
  }
  // Alias (id legado) → se acumula en la clave canónica.
  const pathId = canonicalHeatPath(rawPathId);

  const rawEvents = Array.isArray(body.events) ? body.events.slice(0, MAX_BATCH) : [];
  const events = rawEvents.map(normalizeEvent).filter(Boolean);
  if (!events.length) return json({ ok: true, accepted: 0 }, 200, cors);

  // El Durable Object agrupa eventos y respeta el presupuesto diario de KV.
  // Si el objeto falta o falla, la demo no escribe KV (leads y login no se tocan).
  await persistDemoHeatEvents(env, pathId, events, Date.now(), ctx);
  return json({ ok: true, accepted: events.length }, 202, cors);
}

export async function handleDemoHeatRead(request, env, cors) {
  const gate = await requireAdmin(request, env, cors);
  if (gate.error) return gate.error;

  const url = new URL(request.url);
  const only = url.searchParams.get('path') || '';
  const ids = isHeatPath(only) ? [canonicalHeatPath(only)] : HEAT_PATHS;

  const paths = {};
  for (const id of ids) {
    const bucket = await readBucket(env, id);
    paths[id] = {
      counts: bucket.counts,
      sessions: bucket.sessions,
      grid: bucket.grid,
      hits: bucket.hits.slice(0, 240),
      updatedAt: bucket.updatedAt,
    };
  }
  return json({ ok: true, paths }, 200, cors);
}
