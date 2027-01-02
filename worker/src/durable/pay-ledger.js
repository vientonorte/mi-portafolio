/**
 * PayLedger · registro atómico de pedidos, preferencias, pagos y notificaciones.
 *
 * PR A crea la clase, el binding y la migración.
 * PR B escribe pagos y notificaciones con esta interfaz:
 *   getOrder, getOrderByReference, recordPayment, getPayment,
 *   recordNotification, hasNotification.
 *
 * Sin PII: no guarda nombre, correo, teléfono, RUT ni datos de tarjeta.
 */
import { DurableObject } from 'cloudflare:workers';

export { PAY_LEDGER_NAME } from '../lib/pay-ledger.js';

const REUSABLE = new Set(['preference_created', 'pending', 'in_process', 'authorized']);
const PAID = new Set(['paid', 'pagado', 'approved']);
const BLOCKED = new Set(['paid', 'pagado', 'approved', 'needs_review', 'refunded', 'charged_back', 'in_mediation']);
const RETRY_SAME_REF = new Set(['failed', 'unknown']);
/** Si el worker cae con el pedido en reserved, el checkout no queda en 409 para siempre. */
export const RESERVED_TTL_MS = 30_000;

function randomRef() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function rowToOrder(row) {
  if (!row) return null;
  return {
    orderId: row.order_id,
    externalReference: row.external_reference,
    preferenceId: row.preference_id || null,
    initPoint: row.init_point || null,
    expiresAt: row.expires_at == null ? null : Number(row.expires_at),
    status: row.status,
    paymentId: row.payment_id || null,
    amount: Number(row.amount),
    currencyId: row.currency_id,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export class PayLedger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = this.ctx.storage.sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS orders (
        order_id TEXT PRIMARY KEY,
        external_reference TEXT NOT NULL UNIQUE,
        preference_id TEXT,
        init_point TEXT,
        expires_at INTEGER,
        status TEXT NOT NULL,
        payment_id TEXT,
        amount INTEGER NOT NULL,
        currency_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS payments (
        payment_id TEXT PRIMARY KEY,
        order_id TEXT,
        external_reference TEXT,
        status TEXT,
        status_detail TEXT,
        amount INTEGER,
        currency_id TEXT,
        live_mode INTEGER,
        collector_id TEXT,
        date_last_updated TEXT,
        updated_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS notifications (
        notification_id TEXT PRIMARY KEY,
        payment_id TEXT,
        received_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS reconciliations (
        report_id TEXT PRIMARY KEY,
        summary_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
  }

  #orderById(orderId) {
    const rows = this.ctx.storage.sql.exec('SELECT * FROM orders WHERE order_id = ?', String(orderId)).toArray();
    return rowToOrder(rows[0]);
  }

  /**
   * Reserva atómica por pedido. Reutiliza una preferencia vigente.
   * @returns {{ outcome: 'reused'|'creating'|'in_progress'|'paid', order: object }}
   */
  reserveCheckout({ orderId, amount, currencyId, nowMs }) {
    const now = Number(nowMs) || Date.now();
    const id = String(orderId || '');
    const existing = this.#orderById(id);
    if (existing) {
      if (BLOCKED.has(existing.status) || PAID.has(existing.status) || existing.paymentId) {
        return { outcome: 'paid', order: existing };
      }
      const expired = existing.expiresAt != null && existing.expiresAt <= now;
      if (
        existing.preferenceId &&
        existing.initPoint &&
        !expired &&
        REUSABLE.has(existing.status)
      ) {
        return { outcome: 'reused', order: existing };
      }
      if ((existing.status === 'creating' || existing.status === 'reserved') && existing.externalReference) {
        const stale = existing.status === 'reserved' && now - existing.updatedAt > RESERVED_TTL_MS;
        if (!stale) return { outcome: 'in_progress', order: existing };
        this.ctx.storage.sql.exec(
          `UPDATE orders SET updated_at = ? WHERE order_id = ?`,
          now,
          id
        );
        return { outcome: 'creating', order: this.#orderById(id) };
      }
      // Timeout o fallo: se conserva la misma external_reference para buscar el cobro.
      if (RETRY_SAME_REF.has(existing.status) && existing.externalReference) {
        this.ctx.storage.sql.exec(
          `UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ?`,
          'reserved',
          now,
          id
        );
        return { outcome: 'creating', order: this.#orderById(id) };
      }
      const nextRef = randomRef();
      this.ctx.storage.sql.exec(
        `UPDATE orders SET external_reference = ?, preference_id = ?, init_point = ?, expires_at = ?, status = ?, updated_at = ? WHERE order_id = ?`,
        nextRef,
        null,
        null,
        null,
        'reserved',
        now,
        id
      );
      return { outcome: 'creating', order: this.#orderById(id) };
    }

    const externalReference = randomRef();
    this.ctx.storage.sql.exec(
      `INSERT INTO orders (order_id, external_reference, preference_id, init_point, expires_at, status, payment_id, amount, currency_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      externalReference,
      null,
      null,
      null,
      'reserved',
      null,
      Number(amount),
      String(currencyId),
      now,
      now
    );
    return { outcome: 'creating', order: this.#orderById(id) };
  }

  /**
   * Compare-and-set: solo desde reserved o pending.
   * Nunca pisa paid ni needs_review.
   */
  completePreference({ orderId, preferenceId, initPoint, expiresAt, nowMs }) {
    const now = Number(nowMs) || Date.now();
    const existing = this.#orderById(orderId);
    if (!existing) return null;
    if (existing.status !== 'reserved' && existing.status !== 'pending') {
      return existing;
    }
    this.ctx.storage.sql.exec(
      `UPDATE orders SET preference_id = ?, init_point = ?, expires_at = ?, status = ?, updated_at = ?
       WHERE order_id = ? AND status IN ('reserved', 'pending')`,
      String(preferenceId),
      String(initPoint),
      expiresAt == null ? null : Number(expiresAt),
      'preference_created',
      now,
      String(orderId)
    );
    return this.#orderById(orderId);
  }

  failCheckout({ orderId, nowMs }) {
    const now = Number(nowMs) || Date.now();
    const existing = this.#orderById(orderId);
    if (existing && (existing.status === 'creating' || existing.status === 'reserved')) {
      this.ctx.storage.sql.exec(
        `UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ?`,
        'failed',
        now,
        String(orderId)
      );
    }
    return this.#orderById(orderId);
  }

  /** Timeout u otra respuesta incierta: no se cambia la external_reference. */
  markUnknown({ orderId, nowMs }) {
    const now = Number(nowMs) || Date.now();
    const existing = this.#orderById(orderId);
    if (existing && (existing.status === 'creating' || existing.status === 'reserved' || existing.status === 'unknown')) {
      this.ctx.storage.sql.exec(
        `UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ?`,
        'unknown',
        now,
        String(orderId)
      );
    }
    return this.#orderById(orderId);
  }

  /** PR B · marca revisión. Conserva payment_id si viene; completePreference no pisa este estado. */
  markNeedsReview({ orderId, paymentId, nowMs }) {
    const now = Number(nowMs) || Date.now();
    const existing = this.#orderById(orderId);
    const keptPaymentId = paymentId != null && paymentId !== '' ? String(paymentId) : existing?.paymentId ?? null;
    this.ctx.storage.sql.exec(
      `UPDATE orders SET status = ?, payment_id = ?, updated_at = ? WHERE order_id = ?`,
      'needs_review',
      keptPaymentId,
      now,
      String(orderId)
    );
    return this.#orderById(orderId);
  }

  /** Solo tests / PR B: deja un estado terminal o de revisión sin pasar por checkout. */
  setOrderStatus({ orderId, status, paymentId, nowMs }) {
    const now = Number(nowMs) || Date.now();
    const existing = this.#orderById(orderId);
    const keptPaymentId = paymentId !== undefined ? paymentId : existing?.paymentId ?? null;
    this.ctx.storage.sql.exec(
      `UPDATE orders SET status = ?, payment_id = ?, updated_at = ? WHERE order_id = ?`,
      String(status),
      keptPaymentId,
      now,
      String(orderId)
    );
    return this.#orderById(orderId);
  }

  /** PR B · marca el pedido pagado. Un checkout posterior responde 409. */
  markPaid({ orderId, paymentId, nowMs }) {
    const now = Number(nowMs) || Date.now();
    this.ctx.storage.sql.exec(
      `UPDATE orders SET status = ?, payment_id = ?, updated_at = ? WHERE order_id = ?`,
      'paid',
      paymentId ?? null,
      now,
      String(orderId)
    );
    return this.#orderById(orderId);
  }

  getOrder({ orderId }) {
    return this.#orderById(orderId);
  }

  getOrderByReference({ externalReference }) {
    const rows = this.ctx.storage.sql
      .exec('SELECT * FROM orders WHERE external_reference = ?', String(externalReference || ''))
      .toArray();
    return rowToOrder(rows[0]);
  }

  /** PR B · upsert del pago consultado. Sin PII. */
  recordPayment(row = {}) {
    const now = Number(row.nowMs) || Date.now();
    this.ctx.storage.sql.exec(
      `INSERT INTO payments (payment_id, order_id, external_reference, status, status_detail, amount, currency_id, live_mode, collector_id, date_last_updated, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(payment_id) DO UPDATE SET
         order_id = excluded.order_id,
         external_reference = excluded.external_reference,
         status = excluded.status,
         status_detail = excluded.status_detail,
         amount = excluded.amount,
         currency_id = excluded.currency_id,
         live_mode = excluded.live_mode,
         collector_id = excluded.collector_id,
         date_last_updated = excluded.date_last_updated,
         updated_at = excluded.updated_at`,
      String(row.paymentId),
      row.orderId ?? null,
      row.externalReference ?? null,
      row.status ?? null,
      row.statusDetail ?? null,
      row.amount ?? null,
      row.currencyId ?? null,
      row.liveMode == null ? null : row.liveMode ? 1 : 0,
      row.collectorId ?? null,
      row.dateLastUpdated ?? null,
      now
    );
    return { ok: true };
  }

  getPayment({ paymentId }) {
    const rows = this.ctx.storage.sql.exec('SELECT * FROM payments WHERE payment_id = ?', String(paymentId)).toArray();
    return rows[0] || null;
  }

  /** PR B · dedupe de notificaciones. */
  recordNotification({ notificationId, paymentId, nowMs }) {
    const id = String(notificationId || '');
    if (this.hasNotification({ notificationId: id })) return { duplicate: true };
    this.ctx.storage.sql.exec(
      `INSERT INTO notifications (notification_id, payment_id, received_at) VALUES (?, ?, ?)`,
      id,
      paymentId ?? null,
      Number(nowMs) || Date.now()
    );
    return { duplicate: false };
  }

  hasNotification({ notificationId }) {
    const rows = this.ctx.storage.sql
      .exec('SELECT notification_id FROM notifications WHERE notification_id = ?', String(notificationId || ''))
      .toArray();
    return rows.length > 0;
  }

  /** R4 · listado sin PII para conciliación. */
  listOrders() {
    const rows = this.ctx.storage.sql.exec('SELECT * FROM orders').toArray();
    return rows.map((row) => rowToOrder(row));
  }

  listPayments() {
    const rows = this.ctx.storage.sql.exec('SELECT * FROM payments').toArray();
    return rows.map((row) => ({
      paymentId: row.payment_id,
      orderId: row.order_id || null,
      externalReference: row.external_reference || null,
      status: row.status || null,
      amount: row.amount == null ? null : Number(row.amount),
      currencyId: row.currency_id || null,
    }));
  }

  /** Idempotente por report_id: repetir el mismo día reemplaza el resumen. */
  saveReconciliation({ reportId, summary, nowMs }) {
    const id = String(reportId || '');
    const now = Number(nowMs) || Date.now();
    this.ctx.storage.sql.exec(
      `INSERT INTO reconciliations (report_id, summary_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(report_id) DO UPDATE SET
         summary_json = excluded.summary_json,
         updated_at = excluded.updated_at`,
      id,
      JSON.stringify(summary ?? {}),
      now
    );
    return { ok: true, reportId: id };
  }

  getReconciliation({ reportId }) {
    const rows = this.ctx.storage.sql
      .exec('SELECT * FROM reconciliations WHERE report_id = ?', String(reportId || ''))
      .toArray();
    if (!rows[0]) return null;
    try {
      return { reportId: rows[0].report_id, summary: JSON.parse(rows[0].summary_json), updatedAt: Number(rows[0].updated_at) };
    } catch {
      return { reportId: rows[0].report_id, summary: null, updatedAt: Number(rows[0].updated_at) };
    }
  }

  listReconciliations() {
    const rows = this.ctx.storage.sql.exec('SELECT report_id, updated_at FROM reconciliations').toArray();
    return rows.map((row) => ({ reportId: row.report_id, updatedAt: Number(row.updated_at) }));
  }
}
