/** Nombre estable de la instancia única de PayLedger. Sin importar el runtime de Workers. */
export const PAY_LEDGER_NAME = 'vn-pay-ledger-v1';

export function payLedgerStub(env) {
  const ns = env && env.PAY_LEDGER;
  if (!ns || typeof ns.idFromName !== 'function' || typeof ns.get !== 'function') return null;
  return ns.get(ns.idFromName(PAY_LEDGER_NAME));
}
