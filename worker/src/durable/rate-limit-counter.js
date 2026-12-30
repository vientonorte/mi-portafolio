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
const COUNTER_MAX_ROWS = 4096;
const COUNTER_PRUNE_EVERY_SEC = 60;
const PENDING_MAX_EVENTS = 400;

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
    this.kvHold = null;
    this.releaseKvHold = null;
    this.failNextKvWrites = 0;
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
      try {
        this.ctx.storage.sql.exec(
          'ALTER TABLE demo_budget ADD COLUMN reserved INTEGER NOT NULL DEFAULT 0'
        );
      } catch {
        // La columna ya existe en objetos creados con este esquema.
      }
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
    // Sin índice en expires_at: el prune es cada 60 s y un índice encarecería cada escritura.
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

  budgetState(nowMs = Date.now()) {
    const day = utcDay(nowMs);
    const budget = intOr(
      this.testConfig?.budget ?? this.env.DEMO_HEAT_KV_WRITE_BUDGET,
      DEFAULT_DEMO_HEAT_KV_WRITE_BUDGET
    );
    const row = this.ctx.storage.sql
      .exec('SELECT writes, reserved FROM demo_budget WHERE day = ?', day)
      .toArray()[0];
    const writes = row ? Number(row.writes) || 0 : 0;
    const reserved = row ? Number(row.reserved) || 0 : 0;
    const remaining = Math.max(0, budget - writes - reserved);
    return {
      day,
      writes,
      reserved,
      budget,
      remaining,
      exhausted: writes >= budget,
      held: writes < budget && remaining <= 0,
    };
  }

  dropPendingIfExhausted(nowMs) {
    const state = this.budgetState(nowMs);
    if (!state.exhausted) return null;
    this.ctx.storage.sql.exec('DELETE FROM demo_pending');
    return { persisted: false, queued: 0, budgetExhausted: true, ...state };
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

    const exhausted = this.dropPendingIfExhausted(now);
    if (exhausted) return exhausted;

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

    const afterQueue = this.budgetState(now);
    if (afterQueue.held) {
      await this.scheduleRetry();
      return { persisted: false, queued: queued.length, budgetHeld: true, ...afterQueue };
    }

    const flushEvents = this.flushEvents();
    const flushMs = this.flushMs();
    const due = queued.length >= flushEvents || now - firstAt >= flushMs;
    if (!due) {
      await this.scheduleFlush(flushMs);
      return { persisted: false, queued: queued.length, ...this.budgetState(now) };
    }
    try {
      return await this.flushPath(id, now);
    } catch {
      // flushPath ya reencoló y programó el reintento. El RPC no debe tumbar el POST.
      return { persisted: false, queued: 0, writeFailed: true, ...this.budgetState(now) };
    }
  }

  flushEvents() {
    return intOr(
      this.testConfig?.flushEvents ?? this.env.DEMO_HEAT_FLUSH_EVENTS,
      DEFAULT_DEMO_HEAT_FLUSH_EVENTS
    );
  }

  flushMs() {
    return intOr(
      this.testConfig?.flushMs ?? this.env.DEMO_HEAT_FLUSH_MS,
      DEFAULT_DEMO_HEAT_FLUSH_MS,
      0
    );
  }

  reserveWrite(nowMs) {
    const state = this.budgetState(nowMs);
    if (state.remaining <= 0) return false;
    this.ctx.storage.sql.exec(
      `INSERT INTO demo_budget (day, writes, reserved) VALUES (?, 0, 1)
       ON CONFLICT(day) DO UPDATE SET reserved = reserved + 1`,
      state.day
    );
    this.ctx.storage.sql.exec('DELETE FROM demo_budget WHERE day < ?', state.day);
    return true;
  }

  commitWrite(nowMs) {
    const day = utcDay(nowMs);
    this.ctx.storage.sql.exec(
      `UPDATE demo_budget
       SET writes = writes + 1,
           reserved = CASE WHEN reserved > 0 THEN reserved - 1 ELSE 0 END
       WHERE day = ?`,
      day
    );
  }

  releaseWrite(nowMs) {
    const day = utcDay(nowMs);
    this.ctx.storage.sql.exec(
      'UPDATE demo_budget SET reserved = reserved - 1 WHERE day = ? AND reserved > 0',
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

  pendingRow(pathId) {
    const row = this.ctx.storage.sql
      .exec('SELECT events, first_at FROM demo_pending WHERE path_id = ?', pathId)
      .toArray()[0];
    if (!row) return null;
    let events = [];
    try {
      events = JSON.parse(row.events);
    } catch {
      events = [];
    }
    if (!Array.isArray(events)) events = [];
    return { events, firstAt: Number(row.first_at) || 0 };
  }

  async flushPath(pathId, nowMs = Date.now()) {
    const now = Number(nowMs) || Date.now();
    if (this.flushingPaths.has(pathId)) {
      await this.scheduleRetry();
      const pending = this.pendingRow(pathId);
      return {
        persisted: false,
        queued: pending ? pending.events.length : 0,
        busy: true,
        ...this.budgetState(now),
      };
    }
    const exhausted = this.dropPendingIfExhausted(now);
    if (exhausted) return exhausted;
    const state = this.budgetState(now);
    if (state.held) {
      await this.scheduleRetry();
      const pending = this.pendingRow(pathId);
      return {
        persisted: false,
        queued: pending ? pending.events.length : 0,
        budgetHeld: true,
        ...state,
      };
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
      const again = this.dropPendingIfExhausted(now);
      if (again) return again;
      await this.scheduleRetry();
      return { persisted: false, queued: events.length, budgetHeld: true, ...this.budgetState(now) };
    }
    this.ctx.storage.sql.exec('DELETE FROM demo_pending WHERE path_id = ?', pathId);
    this.flushingPaths.add(pathId);

    try {
      await this.waitForTestKvHold();
      if (this.consumeTestKvFailure()) throw new Error('kv-write-failed');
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
      this.commitWrite(now);
    } catch (err) {
      this.releaseWrite(now);
      this.requeueEvents(pathId, events, now);
      await this.scheduleRetry();
      throw err;
    } finally {
      this.flushingPaths.delete(pathId);
    }

    const leftover = this.pendingRow(pathId);
    if (leftover && leftover.events.length) {
      const due =
        leftover.events.length >= this.flushEvents() || now - leftover.firstAt >= this.flushMs();
      if (due) return this.flushPath(pathId, Date.now());
      await this.scheduleFlush(this.flushMs());
      return { persisted: true, queued: leftover.events.length, ...this.budgetState(now) };
    }

    return { persisted: true, queued: 0, ...this.budgetState(now) };
  }

  async flushAll(nowMs = Date.now()) {
    const rows = this.ctx.storage.sql.exec('SELECT path_id FROM demo_pending').toArray();
    const results = [];
    for (const row of rows) {
      results.push(await this.flushPath(row.path_id, nowMs));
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
    if (left && Number(left.n) > 0) {
      await this.scheduleFlush(this.flushMs());
    }
  }

  async scheduleRetry() {
    await this.scheduleFlush(1000);
  }

  async scheduleFlush(flushMs) {
    if (!this.env.ADMIN_KV) return;
    const when = Date.now() + Math.max(Number(flushMs) || 0, 1000);
    const current = await this.ctx.storage.getAlarm();
    if (current == null || current > when) {
      await this.ctx.storage.setAlarm(when);
    }
  }

  testsEnabled() {
    return this.env.RATE_LIMIT_TEST_RESET === '1';
  }

  async waitForTestKvHold() {
    if (!this.testsEnabled() || !this.kvHold) return;
    await this.kvHold;
  }

  consumeTestKvFailure() {
    if (!this.testsEnabled() || this.failNextKvWrites <= 0) return false;
    this.failNextKvWrites -= 1;
    return true;
  }

  /** Solo tests locales: Miniflare activa RATE_LIMIT_TEST_RESET. Prod no declara esa var. */
  resetForTests() {
    if (!this.testsEnabled()) {
      throw new Error('reset disabled');
    }
    this.testConfig = null;
    this.lastPruneSec = 0;
    this.flushingPaths.clear();
    this.failNextKvWrites = 0;
    if (this.releaseKvHold) this.releaseKvHold();
    this.kvHold = null;
    this.releaseKvHold = null;
    this.ctx.storage.sql.exec('DELETE FROM counters');
    this.ctx.storage.sql.exec('DELETE FROM demo_budget');
    this.ctx.storage.sql.exec('DELETE FROM demo_pending');
    return { ok: true };
  }

  /** Solo tests locales: ajusta presupuesto y umbral de lote sin tocar prod. */
  configureForTests(config = {}) {
    if (!this.testsEnabled()) {
      throw new Error('reset disabled');
    }
    this.testConfig = {
      budget: config.budget,
      flushEvents: config.flushEvents,
      flushMs: config.flushMs,
    };
    return { ok: true };
  }

  holdKvForTests() {
    if (!this.testsEnabled()) throw new Error('reset disabled');
    if (!this.kvHold) {
      this.kvHold = new Promise((resolve) => {
        this.releaseKvHold = resolve;
      });
    }
    return { ok: true };
  }

  releaseKvForTests() {
    if (!this.testsEnabled()) throw new Error('reset disabled');
    if (this.releaseKvHold) this.releaseKvHold();
    this.kvHold = null;
    this.releaseKvHold = null;
    return { ok: true };
  }

  failNextKvWritesForTests(count = 1) {
    if (!this.testsEnabled()) throw new Error('reset disabled');
    this.failNextKvWrites = Math.max(0, Number(count) || 0);
    return { ok: true };
  }

  pendingForTests() {
    if (!this.testsEnabled()) throw new Error('reset disabled');
    return this.ctx.storage.sql.exec('SELECT path_id, events FROM demo_pending').toArray();
  }
}
