/**
 * Doble en memoria de PayLedger para tests unitarios en Node.
 * El Durable Object real se cubre con un SQL falso en pay-mp-checkout.test.js.
 */

const REF_RE = /^[a-f0-9]{32}$/;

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
  const state = { fail };

  function clone(order) {
    return order ? { ...order } : null;
  }

  const api = {
    reserveCheckout({ orderId, amount, currencyId, nowMs }) {
      if (state.fail) throw new Error('ledger-unavailable');
      const now = Number(nowMs) || Date.now();
      const existing = orders.get(orderId);
      if (existing) {
        const expired = existing.expiresAt && existing.expiresAt <= now;
        const reusable =
          existing.preferenceId &&
          existing.initPoint &&
          !expired &&
          existing.status !== 'rejected' &&
          existing.status !== 'expired' &&
          existing.status !== 'cancelled';
        if (reusable) return { outcome: 'reused', order: clone(existing) };
        if (existing.status === 'creating' && existing.externalReference) {
          return { outcome: 'in_progress', order: clone(existing) };
        }
        const nextRef = randomRef();
        byRef.delete(existing.externalReference);
        existing.externalReference = nextRef;
        existing.preferenceId = null;
        existing.initPoint = null;
        existing.expiresAt = null;
        existing.status = 'creating';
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
        status: 'creating',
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
      if (order.status === 'creating') {
        order.status = 'failed';
        order.updatedAt = Number(nowMs) || Date.now();
      }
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
  };

  return {
    state,
    orders,
    idFromName() {
      return 'ledger';
    },
    get() {
      return api;
    },
  };
}

export function attachPayLedger(env, options) {
  env.PAY_LEDGER = makePayLedger(options);
  return env;
}
