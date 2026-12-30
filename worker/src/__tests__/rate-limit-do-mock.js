/**
 * Doble en memoria del Durable Object de límites, para tests unitarios en Node.
 * El conteo concurrente real se prueba en Miniflare.
 */
import { applyEvents, emptyBucket, heatKey } from '../lib/demo-heat.js';

export function makeRateLimitDo({ fail = false, hang = false } = {}) {
  const counters = new Map();
  const pending = new Map();
  let writes = 0;
  let budget = 100;
  let flushEvents = 1;
  const state = { fail, hang, incrementCalls: 0, recordCalls: 0 };

  const api = {
    async increment({ key, limit, windowSec, nowMs }) {
      state.incrementCalls += 1;
      if (state.hang) return new Promise(() => {});
      if (state.fail) throw new Error('do-unavailable');
      const now = Number(nowMs) || Date.now();
      const window = Math.max(60, Number(windowSec) || 600);
      const cap = Math.max(1, Number(limit) || 1);
      const nowSec = Math.floor(now / 1000);
      const windowIdx = Math.floor(nowSec / window);
      const retryAfter = Math.max(1, window - (nowSec % window));
      const current = counters.get(key);
      const count = current && current.windowIdx === windowIdx ? current.count : 0;
      if (count >= cap) return { limited: true, retryAfter, count };
      counters.set(key, { count: count + 1, windowIdx });
      return { limited: false, retryAfter, count: count + 1 };
    },
    async recordDemoHeat({ pathId, events, nowMs }, kv) {
      state.recordCalls += 1;
      if (state.hang) return new Promise(() => {});
      if (state.fail) throw new Error('do-unavailable');
      if (writes >= budget) {
        pending.clear();
        return { persisted: false, budgetExhausted: true, writes, budget };
      }
      const queued = (pending.get(pathId) || []).concat(events || []);
      pending.set(pathId, queued);
      if (queued.length < flushEvents) return { persisted: false, queued: queued.length };
      if (!kv) return { persisted: false };
      const raw = await kv.get(heatKey(pathId));
      let current = emptyBucket();
      if (raw) {
        try {
          current = { ...emptyBucket(), ...JSON.parse(raw) };
        } catch {
          current = emptyBucket();
        }
      }
      const next = applyEvents(current, queued, new Date(nowMs || Date.now()).toISOString());
      await kv.put(heatKey(pathId), JSON.stringify(next));
      pending.delete(pathId);
      writes += 1;
      return { persisted: true, writes, budget };
    },
    configureForTests(config = {}) {
      if (config.budget != null) budget = Number(config.budget);
      if (config.flushEvents != null) flushEvents = Number(config.flushEvents);
      return { ok: true };
    },
    resetForTests() {
      counters.clear();
      pending.clear();
      writes = 0;
      return { ok: true };
    },
    budgetState() {
      return { writes, budget, remaining: Math.max(0, budget - writes) };
    },
  };

  return {
    state,
    idFromName() {
      return 'global';
    },
    get() {
      return {
        increment: (args) => api.increment(args),
        recordDemoHeat: (args) => api.recordDemoHeat(args, this.kv),
        configureForTests: (config) => api.configureForTests(config),
        resetForTests: () => api.resetForTests(),
        budgetState: () => api.budgetState(),
        flushAll: async () => [],
      };
    },
    bindKv(kv) {
      this.kv = kv;
    },
  };
}

export function attachRateLimitDo(env, options) {
  const ns = makeRateLimitDo(options);
  ns.bindKv(env.ADMIN_KV);
  env.RATE_LIMIT_DO = ns;
  return env;
}
