/**
 * Doble en memoria de PayLedger. Los criterios coinciden con el Durable Object real.
 * Los casos de timeout y pedido pagado se prueban también contra el DO en Miniflare.
 */

import { nextPayOrderState } from '../lib/pay-ledger.js';

const REF_RE = /^[a-f0-9]{32}$/;
const REUSABLE = new Set(['preference_created', 'pending', 'in_process', 'authorized']);
const PAID = new Set(['paid', 'pagado', 'approved']);
const BLOCKED = new Set(['paid', 'pagado', 'approved', 'needs_review', 'refunded', 'charged_back', 'in_mediation']);
const RETRY_SAME_REF = new Set(['failed', 'unknown']);
const RESERVED_TTL_MS = 30_000;

function randomRef() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function makePayLedger({ fail = false } = {}) {
  const orders = new Map();
  const byRef = new Map();
  const payments = new Map();
  const notifications = new Map();
  const state = { fail, getCalls: 0, applyCalls: 0 };

  function clone(order) {
    return order ? { ...order } : null;
  }

  const api = {
    reserveCheckout({ orderId, amount, currencyId, nowMs }) {
      if (state.fail) throw new Error('ledger-unavailable');
      const now = Number(nowMs) || Date.now();
      const existing = orders.get(orderId);
      if (existing) {
        if (BLOCKED.has(existing.status) || PAID.has(existing.status) || existing.paymentId) {
          return { outcome: 'paid', order: clone(existing) };
        }
        const expired = existing.expiresAt && existing.expiresAt <= now;
        if (existing.preferenceId && existing.initPoint && !expired && REUSABLE.has(existing.status)) {
          return { outcome: 'reused', order: clone(existing) };
        }
        if ((existing.status === 'creating' || existing.status === 'reserved') && existing.externalReference) {
          const stale = existing.status === 'reserved' && now - existing.updatedAt > RESERVED_TTL_MS;
          if (!stale) return { outcome: 'in_progress', order: clone(existing) };
          existing.updatedAt = now;
          return { outcome: 'creating', order: clone(existing) };
        }
        if (RETRY_SAME_REF.has(existing.status) && existing.externalReference) {
          existing.status = 'reserved';
          existing.updatedAt = now;
          return { outcome: 'creating', order: clone(existing) };
        }
        const nextRef = randomRef();
        byRef.delete(existing.externalReference);
        existing.externalReference = nextRef;
        existing.preferenceId = null;
        existing.initPoint = null;
        existing.expiresAt = null;
        existing.status = 'reserved';
        existing.updatedAt = now;
        byRef.set(nextRef, orderId);
        return { outcome: 'creating', order: clone(existing) };
      }
      const externalReference = randomRef();
      const order = {
        orderId,
        externalReference,
        preferenceId: null,
        initPoint: null,
        expiresAt: null,
        status: 'reserved',
        paymentId: null,
        amount,
        currencyId,
        createdAt: now,
        updatedAt: now,
      };
      orders.set(orderId, order);
      byRef.set(externalReference, orderId);
      return { outcome: 'creating', order: clone(order) };
    },
    completePreference({ orderId, preferenceId, initPoint, expiresAt, nowMs }) {
      if (state.fail) throw new Error('ledger-unavailable');
      const order = orders.get(orderId);
      if (!order) return null;
      if (order.status !== 'reserved' && order.status !== 'pending') {
        return clone(order);
      }
      order.preferenceId = preferenceId;
      order.initPoint = initPoint;
      order.expiresAt = expiresAt ?? null;
      order.status = 'preference_created';
      order.updatedAt = Number(nowMs) || Date.now();
      return clone(order);
    },
    failCheckout({ orderId, nowMs }) {
      const order = orders.get(orderId);
      if (!order) return null;
      if (order.status === 'creating' || order.status === 'reserved') {
        order.status = 'failed';
        order.updatedAt = Number(nowMs) || Date.now();
      }
      return clone(order);
    },
    markUnknown({ orderId, nowMs }) {
      const order = orders.get(orderId);
      if (!order) return null;
      if (order.status === 'creating' || order.status === 'reserved' || order.status === 'unknown') {
        order.status = 'unknown';
        order.updatedAt = Number(nowMs) || Date.now();
      }
      return clone(order);
    },
    markNeedsReview({ orderId, paymentId, nowMs }) {
      const order = orders.get(orderId);
      if (!order) return null;
      order.status = 'needs_review';
      if (paymentId != null && paymentId !== '') order.paymentId = String(paymentId);
      order.updatedAt = Number(nowMs) || Date.now();
      return clone(order);
    },
    setOrderStatus({ orderId, status, paymentId, nowMs }) {
      const order = orders.get(orderId);
      if (!order) return null;
      order.status = String(status);
      if (paymentId !== undefined) order.paymentId = paymentId;
      order.updatedAt = Number(nowMs) || Date.now();
      return clone(order);
    },
    markPaid({ orderId, paymentId, nowMs }) {
      const order = orders.get(orderId);
      if (!order) return null;
      order.status = 'paid';
      order.paymentId = paymentId ?? null;
      order.updatedAt = Number(nowMs) || Date.now();
      return clone(order);
    },
    getOrder({ orderId }) {
      return clone(orders.get(orderId) || null);
    },
    getOrderByReference({ externalReference }) {
      if (!REF_RE.test(String(externalReference || ''))) return null;
      const orderId = byRef.get(externalReference);
      return orderId ? clone(orders.get(orderId)) : null;
    },
    recordPayment(row) {
      if (state.fail) throw new Error('ledger-unavailable');
      payments.set(String(row.paymentId), { ...row });
      return { ok: true };
    },
    getPayment({ paymentId }) {
      const row = payments.get(String(paymentId));
      return row ? { ...row } : null;
    },
    recordNotification({ notificationId, paymentId, nowMs }) {
      if (state.fail) throw new Error('ledger-unavailable');
      const id = String(notificationId);
      if (notifications.has(id)) return { duplicate: true };
      notifications.set(id, { notificationId: id, paymentId: paymentId ?? null, receivedAt: Number(nowMs) || Date.now() });
      return { duplicate: false };
    },
    hasNotification({ notificationId }) {
      return notifications.has(String(notificationId));
    },
    seedOrder({ orderId = 'ord-fixture', externalReference, amount = 30000, currencyId = 'CLP', status = 'preference_created' }) {
      const now = Date.now();
      const order = {
        orderId,
        externalReference,
        preferenceId: 'pref-fixture',
        initPoint: 'https://sandbox.mercadopago.cl/checkout/v1/redirect?pref_id=pref-fixture',
        expiresAt: now + 60_000,
        status,
        paymentId: null,
        amount,
        currencyId,
        createdAt: now,
        updatedAt: now,
      };
      orders.set(orderId, order);
      byRef.set(externalReference, orderId);
      return clone(order);
    },
    applyWebhookPayment({ notificationId, paymentId, externalReference, classified, record, dateLastUpdated, nowMs }) {
      state.applyCalls += 1;
      if (state.fail) throw new Error('ledger-unavailable');
      const orderId = byRef.get(externalReference);
      const order = orderId ? orders.get(orderId) : null;
      if (!order) return { missing: true };
      if (notifications.has(String(notificationId))) return { duplicate: true, order: clone(order) };

      const existing = payments.get(String(paymentId));
      const incomingAt = Date.parse(dateLastUpdated || '') || 0;
      const storedAt = Date.parse(existing?.dateLastUpdated || '') || 0;
      const stale = Boolean(existing && incomingAt && storedAt && incomingAt < storedAt);

      if (!stale) {
        payments.set(String(paymentId), {
          paymentId: String(paymentId),
          orderId: order.orderId,
          externalReference: order.externalReference,
          status: record?.status ?? null,
          statusDetail: record?.statusDetail ?? null,
          amount: record?.amount ?? null,
          currencyId: record?.currency ?? null,
          liveMode: record?.liveMode,
          collectorId: record?.collectorId ?? null,
          dateLastUpdated: dateLastUpdated ?? null,
        });
        const next = nextPayOrderState(order, classified, paymentId);
        order.status = next.status;
        order.paymentId = next.paymentId;
        order.updatedAt = Number(nowMs) || Date.now();
      }

      notifications.set(String(notificationId), {
        notificationId: String(notificationId),
        paymentId: paymentId ?? null,
        receivedAt: Number(nowMs) || Date.now(),
      });
      return { duplicate: false, stale, order: clone(order) };
    },
  };

  return {
    state,
    orders,
    payments,
    notifications,
    idFromName() {
      return 'ledger';
    },
    get() {
      state.getCalls += 1;
      return api;
    },
    snapshot() {
      return {
        orders: [...orders.values()].map((order) => ({ ...order })),
        payments: [...payments.values()].map((row) => ({ ...row })),
        notifications: [...notifications.values()].map((row) => ({ ...row })),
      };
    },
  };
}

export function attachPayLedger(env, options) {
  env.PAY_LEDGER = makePayLedger(options);
  return env;
}
