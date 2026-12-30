/**
 * Contador atómico compartido (Durable Object + SQLite, plan gratuito).
 *
 * Una instancia (`vn-rate-limit-v1`) lleva:
 *   - cupos de contacto, leads, booking, diagnóstico y arranque admin;
 *   - presupuesto diario de escrituras KV de /api/demo/heat;
 *   - cola de eventos de la demo, para no escribir KV en cada POST.
 *
 * El objeto es de un solo hilo: incrementos concurrentes se serializan.
 * No guarda IP, nombre, correo, teléfono ni cuerpo de formularios.
 */
import { DurableObject } from 'cloudflare:workers';
import {
  applyEvents,
  emptyBucket,
  heatKey,
} from '../lib/demo-heat.js';

export { RATE_LIMIT_DO_NAME } from '../lib/rate-limit-do.js';
export const DEFAULT_DEMO_HEAT_KV_WRITE_BUDGET = 100;
export const DEFAULT_DEMO_HEAT_FLUSH_EVENTS = 16;
export const DEFAULT_DEMO_HEAT_FLUSH_MS = 30_000;
export const COUNTER_MAX_ROWS = 4096;
/** Limpieza del contador: como máximo cada 5 min, para cuidar lecturas SQLite. */
export const COUNTER_PRUNE_EVERY_SEC = 300;
const PENDING_MAX_EVENTS = 400;
/** Reintentos de volcado KV tras un fallo. Acotados; no superan el presupuesto diario. */
export const DEMO_HEAT_FLUSH_MAX_RETRIES = 3;
export const DEMO_HEAT_FLUSH_RETRY_MS = 5_000;

function utcDay(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function intOr(value, fallback, min = 1) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

export class RateLimitCounter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.testConfig = null;
    this.lastPruneSec = 0;
    this.flushingPaths = new Set();
    this.flushRetries = new Map();
    this.holdFlush = null;
    this.kvFailRemaining = 0;
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS counters (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          window_idx INTEGER NOT NULL,
          expires_at INTEGER NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS demo_budget (
          day TEXT PRIMARY KEY,
          writes INTEGER NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS demo_pending (
          path_id TEXT PRIMARY KEY,
          events TEXT NOT NULL,
          first_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
    });
  }

  /**
   * Incrementa el cupo de `key` en la ventana vigente.
   * @returns {{ limited: boolean, retryAfter: number, count: number }}
   */
  increment({ key, limit, windowSec, nowMs }) {
    const now = Number(nowMs) || Date.now();
    const window = Math.max(60, Number(windowSec) || 600);
    const cap = Math.max(1, Number(limit) || 1);
    const nowSec = Math.floor(now / 1000);
    const windowIdx = Math.floor(nowSec / window);
    const retryAfter = Math.max(1, window - (nowSec % window));
    const expiresAt = nowSec + window + 60;
    const safeKey = String(key || '').slice(0, 180);

    this.maybePruneCounters(nowSec);

    const rows = this.ctx.storage.sql
      .exec('SELECT count, window_idx FROM counters WHERE key = ?', safeKey)
      .toArray();
    const current = rows[0];
    const count = current && current.window_idx === windowIdx ? Number(current.count) || 0 : 0;
    if (count >= cap) return { limited: true, retryAfter, count };

    this.ctx.storage.sql.exec(
      `INSERT INTO counters (key, count, window_idx, expires_at)
       VALUES (?, 1, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_idx = excluded.window_idx THEN count + 1 ELSE 1 END,
         window_idx = excluded.window_idx,
         expires_at = excluded.expires_at`,
      safeKey,
      windowIdx,
      expiresAt
    );

    return { limited: false, retryAfter, count: count + 1 };
  }

  maybePruneCounters(nowSec) {
    if (this.lastPruneSec && nowSec - this.lastPruneSec < COUNTER_PRUNE_EVERY_SEC) return;
    this.lastPruneSec = nowSec;
    // Sin índice en expires_at: el prune es cada 5 min y un índice encarecería cada escritura.
    this.ctx.storage.sql.exec('DELETE FROM counters WHERE expires_at <= ?', nowSec);
    const size = this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM counters').toArray()[0];
    if (size && Number(size.n) > COUNTER_MAX_ROWS) {
      this.ctx.storage.sql.exec(
        `DELETE FROM counters WHERE key IN (
           SELECT key FROM counters ORDER BY expires_at ASC LIMIT ?
         )`,
        Number(size.n) - COUNTER_MAX_ROWS
      );
    }
  }

  pendingEvents(pathId) {
    const row = this.ctx.storage.sql
      .exec('SELECT events FROM demo_pending WHERE path_id = ?', pathId)
      .toArray()[0];
    if (!row) return [];
    try {
      const parsed = JSON.parse(row.events);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  flushDelayMs() {
    return intOr(
      this.testConfig?.flushMs ?? this.env.DEMO_HEAT_FLUSH_MS,
      DEFAULT_DEMO_HEAT_FLUSH_MS,
      0
    );
  }

  budgetState(nowMs = Date.now()) {
    const day = utcDay(nowMs);
    const budget = intOr(
      this.testConfig?.budget ?? this.env.DEMO_HEAT_KV_WRITE_BUDGET,
      DEFAULT_DEMO_HEAT_KV_WRITE_BUDGET
    );
    const row = this.ctx.storage.sql
      .exec('SELECT writes FROM demo_budget WHERE day = ?', day)
      .toArray()[0];
    const writes = row ? Number(row.writes) || 0 : 0;
    return { day, writes, budget, remaining: Math.max(0, budget - writes) };
  }

  /**
   * Encola eventos de la demo y, si corresponde, vuelca un lote a ADMIN_KV.
   * Si el presupuesto diario se agotó, descarta la cola y no escribe KV.
   */
  async recordDemoHeat({ pathId, events, nowMs } = {}) {
    const now = Number(nowMs) || Date.now();
    const id = String(pathId || '');
    const incoming = Array.isArray(events) ? events : [];
    if (!id || !incoming.length) return { persisted: false, queued: 0 };

    const state = this.budgetState(now);
    if (state.remaining <= 0) {
      this.ctx.storage.sql.exec('DELETE FROM demo_pending');
      return { persisted: false, queued: 0, budgetExhausted: true, ...state };
    }

    const existing = this.ctx.storage.sql
      .exec('SELECT events, first_at FROM demo_pending WHERE path_id = ?', id)
      .toArray()[0];
    let queued = [];
    if (existing) {
      try {
        queued = JSON.parse(existing.events);
      } catch {
        queued = [];
      }
    }
    if (!Array.isArray(queued)) queued = [];
    queued = queued.concat(incoming).slice(-PENDING_MAX_EVENTS);
    this.flushRetries.delete(id);
    const firstAt = existing ? Number(existing.first_at) || now : now;

    this.ctx.storage.sql.exec(
      `INSERT INTO demo_pending (path_id, events, first_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(path_id) DO UPDATE SET
         events = excluded.events,
         updated_at = excluded.updated_at`,
      id,
      JSON.stringify(queued),
      firstAt,
      now
    );

    const flushEvents = intOr(
      this.testConfig?.flushEvents ?? this.env.DEMO_HEAT_FLUSH_EVENTS,
      DEFAULT_DEMO_HEAT_FLUSH_EVENTS
    );
    const flushMs = intOr(
      this.testConfig?.flushMs ?? this.env.DEMO_HEAT_FLUSH_MS,
      DEFAULT_DEMO_HEAT_FLUSH_MS,
      0
    );
    const due = queued.length >= flushEvents || now - firstAt >= flushMs;
    if (!due) {
      await this.scheduleFlush(flushMs);
      return { persisted: false, queued: queued.length, ...this.budgetState(now) };
    }
    return this.flushPath(id, now);
  }

  reserveWrite(nowMs) {
    const state = this.budgetState(nowMs);
    if (state.remaining <= 0) return false;
    this.ctx.storage.sql.exec(
      `INSERT INTO demo_budget (day, writes) VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET writes = writes + 1`,
      state.day
    );
    this.ctx.storage.sql.exec('DELETE FROM demo_budget WHERE day < ?', state.day);
    return true;
  }

  releaseWrite(nowMs) {
    const day = utcDay(nowMs);
    this.ctx.storage.sql.exec(
      'UPDATE demo_budget SET writes = writes - 1 WHERE day = ? AND writes > 0',
      day
    );
  }

  requeueEvents(pathId, events, nowMs) {
    if (!Array.isArray(events) || !events.length) return;
    const existing = this.ctx.storage.sql
      .exec('SELECT events, first_at FROM demo_pending WHERE path_id = ?', pathId)
      .toArray()[0];
    let queued = [];
    if (existing) {
      try {
        queued = JSON.parse(existing.events);
      } catch {
        queued = [];
      }
    }
    if (!Array.isArray(queued)) queued = [];
    queued = events.concat(queued).slice(-PENDING_MAX_EVENTS);
    const firstAt = existing ? Number(existing.first_at) || nowMs : nowMs;
    this.ctx.storage.sql.exec(
      `INSERT INTO demo_pending (path_id, events, first_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(path_id) DO UPDATE SET
         events = excluded.events,
         first_at = excluded.first_at,
         updated_at = excluded.updated_at`,
      pathId,
      JSON.stringify(queued),
      firstAt,
      nowMs
    );
  }

  async flushPath(pathId, nowMs = Date.now()) {
    const now = Number(nowMs) || Date.now();
    if (this.flushingPaths.has(pathId)) {
      // Otro volcado de esta ruta está esperando KV. El lote nuevo ya quedó
      // en demo_pending: hay que programar el envío, si no se queda huérfano.
      await this.scheduleFlush(this.flushDelayMs());
      return {
        persisted: false,
        queued: this.pendingEvents(pathId).length,
        busy: true,
        ...this.budgetState(now),
      };
    }
    const state = this.budgetState(now);
    if (state.remaining <= 0) {
      this.ctx.storage.sql.exec('DELETE FROM demo_pending');
      return { persisted: false, queued: 0, budgetExhausted: true, ...state };
    }
    if (!this.env.ADMIN_KV) {
      return { persisted: false, queued: 0, ...state };
    }

    const row = this.ctx.storage.sql
      .exec('SELECT events FROM demo_pending WHERE path_id = ?', pathId)
      .toArray()[0];
    if (!row) return { persisted: false, queued: 0, ...state };

    let events = [];
    try {
      events = JSON.parse(row.events);
    } catch {
      events = [];
    }
    if (!Array.isArray(events) || !events.length) {
      this.ctx.storage.sql.exec('DELETE FROM demo_pending WHERE path_id = ?', pathId);
      return { persisted: false, queued: 0, ...state };
    }

    // Reserva y saca la cola ANTES de esperar KV: un await abre el objeto a
    // otras peticiones. Sin esto, dos volcados concurrentes pueden pasar el
    // mismo remaining y un delete posterior puede borrar eventos nuevos.
    if (!this.reserveWrite(now)) {
      this.ctx.storage.sql.exec('DELETE FROM demo_pending');
      return { persisted: false, queued: 0, budgetExhausted: true, ...this.budgetState(now) };
    }
    this.ctx.storage.sql.exec('DELETE FROM demo_pending WHERE path_id = ?', pathId);
    this.flushingPaths.add(pathId);

    try {
      if (this.holdFlush) await this.holdFlush;
      if (this.kvFailRemaining > 0) {
        this.kvFailRemaining -= 1;
        throw new Error('kv-write-failed');
      }
      const raw = await this.env.ADMIN_KV.get(heatKey(pathId));
      let current = emptyBucket();
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          current = {
            ...emptyBucket(),
            ...parsed,
            counts: { ...emptyBucket().counts, ...(parsed.counts || {}) },
            grid: Array.isArray(parsed.grid) ? parsed.grid : emptyBucket().grid,
            hits: Array.isArray(parsed.hits) ? parsed.hits : [],
          };
        } catch {
          current = emptyBucket();
        }
      }

      const next = applyEvents(current, events);
      await this.env.ADMIN_KV.put(heatKey(pathId), JSON.stringify(next));
    } catch {
      this.releaseWrite(now);
      this.requeueEvents(pathId, events, now);
      await this.scheduleRetry(pathId, now);
      return {
        persisted: false,
        queued: this.pendingEvents(pathId).length,
        retryScheduled: true,
        ...this.budgetState(now),
      };
    } finally {
      this.flushingPaths.delete(pathId);
    }

    this.flushRetries.delete(pathId);
    const leftover = this.pendingEvents(pathId);
    if (leftover.length) {
      await this.scheduleFlush(this.flushDelayMs());
    }
    return { persisted: true, queued: leftover.length, ...this.budgetState(now) };
  }

  async flushAll(nowMs = Date.now()) {
    const rows = this.ctx.storage.sql.exec('SELECT path_id FROM demo_pending').toArray();
    const results = [];
    for (const row of rows) {
      try {
        results.push(await this.flushPath(row.path_id, nowMs));
      } catch {
        results.push({ persisted: false, queued: this.pendingEvents(row.path_id).length });
      }
    }
    return results;
  }

  async alarm() {
    if (!this.env.ADMIN_KV) {
      this.ctx.storage.sql.exec('DELETE FROM demo_pending');
      return;
    }
    await this.flushAll(Date.now());
    const left = this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM demo_pending').toArray()[0];
    if (left && Number(left.n) > 0 && this.canRetryAny()) {
      await this.ctx.storage.setAlarm(Date.now() + Math.max(this.flushDelayMs(), 1000));
    }
  }

  canRetryAny() {
    const rows = this.ctx.storage.sql.exec('SELECT path_id FROM demo_pending').toArray();
    return rows.some((row) => (this.flushRetries.get(row.path_id) || 0) <= DEMO_HEAT_FLUSH_MAX_RETRIES);
  }

  async scheduleRetry(pathId, nowMs) {
    const attempts = (this.flushRetries.get(pathId) || 0) + 1;
    this.flushRetries.set(pathId, attempts);
    if (attempts > DEMO_HEAT_FLUSH_MAX_RETRIES) return;
    if (this.budgetState(nowMs).remaining <= 0) return;
    const delay = DEMO_HEAT_FLUSH_RETRY_MS * attempts;
    const current = await this.ctx.storage.getAlarm();
    const when = Date.now() + delay;
    // Durante alarm() la cita en curso ya venció: hay que volver a programar.
    if (current == null || current <= Date.now() || current > when) {
      await this.ctx.storage.setAlarm(when);
    }
  }

  async scheduleFlush(flushMs) {
    if (!this.env.ADMIN_KV) return;
    const current = await this.ctx.storage.getAlarm();
    if (current == null) {
      await this.ctx.storage.setAlarm(Date.now() + Math.max(flushMs, 1000));
    }
  }

  /** Solo tests locales: Miniflare activa RATE_LIMIT_TEST_RESET. Prod no declara esa var. */
  resetForTests() {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    this.testConfig = null;
    this.lastPruneSec = 0;
    this.flushingPaths.clear();
    this.flushRetries.clear();
    this.holdFlush = null;
    this.kvFailRemaining = 0;
    this.ctx.storage.sql.exec('DELETE FROM counters');
    this.ctx.storage.sql.exec('DELETE FROM demo_budget');
    this.ctx.storage.sql.exec('DELETE FROM demo_pending');
    return { ok: true };
  }

  /** Solo tests locales: intervalo de prune y último instante en que corrió. */
  pruneStateForTests() {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    return { lastPruneSec: this.lastPruneSec, intervalSec: COUNTER_PRUNE_EVERY_SEC };
  }

  /** Solo tests locales: el próximo volcado espera hasta `releaseHoldFlushForTests`. */
  holdFlushForTests() {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    let release;
    this.holdFlush = new Promise((resolve) => {
      release = resolve;
    });
    this.releaseHold = release;
    return { ok: true };
  }

  releaseHoldFlushForTests() {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    if (typeof this.releaseHold === 'function') this.releaseHold();
    this.holdFlush = null;
    this.releaseHold = null;
    return { ok: true };
  }

  failNextKvWritesForTests(count = 1) {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    this.kvFailRemaining = Math.max(0, Number(count) || 0);
    return { ok: true };
  }

  pendingCountForTests(pathId) {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    return this.pendingEvents(pathId).length;
  }

  isFlushingForTests(pathId) {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    return this.flushingPaths.has(pathId);
  }

  alarmAtForTests() {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    return this.ctx.storage.getAlarm();
  }

  /** Solo tests locales: ajusta presupuesto y umbral de lote sin tocar prod. */
  configureForTests(config = {}) {
    if (this.env.RATE_LIMIT_TEST_RESET !== '1') {
      throw new Error('reset disabled');
    }
    this.testConfig = {
      budget: config.budget,
      flushEvents: config.flushEvents,
      flushMs: config.flushMs,
    };
    return { ok: true };
  }
}
