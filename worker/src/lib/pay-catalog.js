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

/** Retorno de Checkout Pro. No marca el pedido pagado. */
export function handlePayReturn(url) {
  const outcome = url.searchParams.get('outcome') || '';
  const ref = url.searchParams.get('ref') || '';
  const safeOutcome = ['success', 'failure', 'pending'].includes(outcome) ? outcome : 'pending';
  const safeRef = /^[a-f0-9]{32}$/.test(ref) ? ref : '';
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="referrer" content="no-referrer" />
  <title>Retorno de pago · Viento Norte</title>
</head>
<body>
  <main>
    <h1>Retorno de pago</h1>
    <p>Esta página no confirma el pago. El estado real se consulta en el servidor.</p>
    <p>Resultado informado por Mercado Pago: ${safeOutcome}.</p>
    ${safeRef ? `<p>Referencia: ${safeRef}</p>` : ''}
  </main>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
