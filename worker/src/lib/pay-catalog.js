/** Catálogo de cobro fijado en el servidor. El cliente no puede cambiar estos valores. */
export const WEB_PYMES = Object.freeze({
  id: 'web-pymes',
  title: 'Web para pymes · Viento Norte',
  quantity: 1,
  currency_id: 'CLP',
  unit_price: 30000,
});

export const PAY_WORKER_ORIGIN = 'https://contact.vientonorte.io';
export const PAY_NOTIFICATION_URL = 'https://contact.vientonorte.io/api/pay/mp/webhook';

export function backUrlsFor(externalReference) {
  const ref = encodeURIComponent(externalReference);
  return {
    success: `${PAY_WORKER_ORIGIN}/api/pay/return?outcome=success&ref=${ref}`,
    failure: `${PAY_WORKER_ORIGIN}/api/pay/return?outcome=failure&ref=${ref}`,
    pending: `${PAY_WORKER_ORIGIN}/api/pay/return?outcome=pending&ref=${ref}`,
  };
}
