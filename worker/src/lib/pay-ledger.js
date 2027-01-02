/** Nombre estable de la instancia única de PayLedger. Sin importar el runtime de Workers. */
export const PAY_LEDGER_NAME = 'vn-pay-ledger-v1';

export function payLedgerStub(env) {
  const ns = env && env.PAY_LEDGER;
  if (!ns || typeof ns.idFromName !== 'function' || typeof ns.get !== 'function') return null;
  return ns.get(ns.idFromName(PAY_LEDGER_NAME));
}

const REVIEW_AFTER_PAID = new Set(['refunded', 'charged_back', 'in_mediation']);

/**
 * Transición de estado del pedido tras un aviso ya clasificado.
 * Pagado es write-once frente a pending/rejected. Un segundo approved distinto marca duplicate_payment.
 * refunded, charged_back o in_mediation no reemplazan paid: el pedido queda en needs_review
 * y conserva payment_id. Un approved posterior no borra esa revisión.
 */
export function nextPayOrderState(order, classified, paymentId) {
  if (order.status === 'needs_review') {
    return { status: 'needs_review', paymentId: order.paymentId };
  }
  const currentPaid = order.status === 'paid' || order.status === 'duplicate_payment';
  if (classified?.paid) {
    if (currentPaid && order.paymentId && String(order.paymentId) !== String(paymentId)) {
      return { status: 'duplicate_payment', paymentId: order.paymentId };
    }
    if (order.status === 'duplicate_payment') {
      return { status: 'duplicate_payment', paymentId: order.paymentId };
    }
    return { status: 'paid', paymentId: String(paymentId) };
  }
  if (currentPaid) {
    if (REVIEW_AFTER_PAID.has(classified?.kind)) {
      return { status: 'needs_review', paymentId: order.paymentId };
    }
    return { status: order.status, paymentId: order.paymentId };
  }
  if (classified?.kind === 'mismatch' || classified?.mismatch) {
    return { status: 'mismatch', paymentId: order.paymentId || null };
  }
  if (classified?.kind === 'authorized' || classified?.kind === 'in_process') {
    return { status: 'pending', paymentId: order.paymentId || null };
  }
  return { status: classified?.kind || 'unknown', paymentId: order.paymentId || null };
}
