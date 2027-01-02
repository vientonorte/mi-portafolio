# Mercado Pago Checkout Pro · PR A (sandbox)

Preferencia creada en el servidor. `PAYMENTS_MODE` queda en `off`. Este archivo no despliega nada, no carga secrets y no autoriza cobros.

Contrato: HU iXKFSYIa y sección 6.1 de `FACTIBILIDAD.md`.

## Rutas de este PR

| Ruta | Quién | Qué hace |
| --- | --- | --- |
| `POST /api/pay/checkout` | Solo admin: sesión + Origin estricto | Crea o reutiliza la preferencia. Precio, moneda, cantidad e ítem salen del servidor. |
| `GET /api/pay/config` | Público | Solo `{ enabled }`. `true` si el modo es `test` (o `live` cuando Rö lo active). |
| `POST /api/pay/mp/webhook` | PR B | Con modo `off`, PR A responde 503. |
| `GET /api/pay/status` | PR B / Fintoc actual | Este PR no cambia el comportamiento de Fintoc. |
| `GET /api/pay/return` | Público, retorno de Checkout Pro | Página mínima. No marca el pedido pagado. |

`POST /api/pay/checkout` **no** es público. Si algún día se abre al público, exige Turnstile verificado en el servidor, límite por IP en el Durable Object y tope diario de preferencias.

El precio, la moneda, la cantidad y el ítem se arman en el servidor (`web-pymes`, cantidad 1, `CLP`, `30000`, título `Web para pymes · Viento Norte`). Si el cliente manda precio, moneda, ítems, `external_reference`, `back_urls` o `notification_url`, responde 400.

`external_reference` es 32 hex, generada en el servidor, única por intento, reservada de forma atómica en `PayLedger`.

`notification_url` y `back_urls` quedan fijas en `https://contact.vientonorte.io`. Las `back_urls` apuntan a `GET /api/pay/return`.

Si `POST /checkout/preferences` vence, el pedido queda `unknown` con la misma `external_reference`. El reintento busca el pago en `/v1/payments/search` y la preferencia en `/checkout/preferences/search` antes de crear otra. Si esas búsquedas fallan, responde 503 y el pedido queda `unknown`. Un pedido `paid`, `pagado`, `approved`, `needs_review`, `refunded`, `charged_back` o `in_mediation` responde 409. Un `reserved` vence a los 30 s para no quedar en 409 si el worker cae.

## Guard

- `PAYMENTS_MODE=off|test|live`. Ausente, vacío o desconocido = `off`.
- Declarado `"off"` en producción y en `[env.qa]`.
- El prefijo `APP_USR` del token no decide el modo.
- `live` no se fija en código, CI, `wrangler.toml` ni el repo.
- `PAYMENTS_MODE` y `MP_EXPECTED_COLLECTOR_ID` se leen solo con `worker/src/lib/payments-mode.js`.
- Si falta `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_EXPECTED_COLLECTOR_ID`, `PAY_LEDGER` o `RATE_LIMIT_DO`, checkout responde 503.
- `/users/me` debe coincidir con `MP_EXPECTED_COLLECTOR_ID`. Si no, fail-closed.
- En modo `test` solo se acepta `live_mode=false` en la preferencia.

Secrets (solo Cloudflare, los carga Rö; nunca en git):

- `MP_ACCESS_TOKEN`
- `MP_WEBHOOK_SECRET`

`MP_EXPECTED_COLLECTOR_ID` es variable, sin valor real en el repo.

## PayLedger

Clase SQLite `PayLedger`, binding `PAY_LEDGER`, migración `v2-pay-ledger` (prod y `[env.qa]`). Separada de `RateLimitCounter`.

Interfaz para PR B: `getOrder`, `getOrderByReference`, `recordPayment`, `getPayment`, `recordNotification`, `hasNotification`.

## TODO · comprobar en sandbox con evidencia

Estos puntos no están cerrados por la documentación oficial. No se dan por verificados:

- TODO: unidad real de `ts` (segundos o milisegundos) en las notificaciones de Checkout Pro de esta cuenta.
- TODO: si los reintentos del webhook vuelven a firmar con un `ts` nuevo.
- TODO: si `POST /checkout/preferences` respeta `X-Idempotency-Key`.
- TODO: si `/users/me` devuelve `tags` con `test_user`. Si aparece, es solo informativo hasta verificarlo en QA. No es control.

## Rollback (ensayo en QA pendiente)

Cloudflare no revierte una migración de Durable Object. `wrangler rollback` a `7a92473` queda bloqueado después de aplicar `v2-pay-ledger`. No usar `deleted_classes` sobre `PayLedger`.

### Pre-deploy (obligatorio, requiere OK de Rö)

Antes de cualquier deploy de pagos, preparar y probar una rama de respaldo, igual que O5kISawh:

- Parte del SHA que esté en producción en ese momento.
- Conserva la migración de `PayLedger`, su binding y su export.
- Tiene `PAYMENTS_MODE=off`, `workers_dev=false` y `preview_urls=false`.
- Se registra su SHA en la tarjeta.

Sin esa rama no hay deploy.

### Pasos del ensayo en QA (pendiente)

1. Anotar el SHA actual del worker de QA.
2. Desplegar en **QA** (nunca prod) el commit que declara `PayLedger` + `v2-pay-ledger`, con `PAYMENTS_MODE=off`.
3. Crear la rama de respaldo desde el SHA de QA previo, **añadiendo** al toml:
   - `[[migrations]] tag = "v2-pay-ledger"` / `new_sqlite_classes = ["PayLedger"]`
   - binding `PAY_LEDGER`
   - export de la clase `PayLedger` (puede quedar sin uso)
   - `PAYMENTS_MODE=off`
4. Desplegar esa rama de respaldo en QA con `--keep-vars`.
5. Comprobar que contacto, leads y `RATE_LIMIT_DO` siguen funcionando.
6. Registrar el SHA de la rama de respaldo en la tarjeta.

No omitir el tag `v2-pay-ledger` para “deshacer” la migración. Eso no es un rollback válido.

Fintoc sigue inerte: este PR no toca sus rutas ni sus tests.

## R4 · Conciliación diaria

- `POST /api/admin/pay/mp/reconcile` (admin + Origin estricto) busca pagos con `GET https://api.mercadopago.com/v1/payments/search` (`credentialedFetch`, timeout 8 s, host fijo) y cruza contra `PayLedger`.
- El POST admin pasa por el Durable Object `RATE_LIMIT_DO` (mismo mecanismo que checkout) antes de llamar a `/v1/payments/search`. Al exceder el cupo responde 429.
- El reporte de liberaciones se parsea desde CSV. En sandbox se usa el fixture simulado `worker/src/__tests__/fixtures/release-report-simulated.csv`. Las cuentas de prueba de Mercado Pago devuelven reportes vacíos.
- Lista pendientes de liberación y diferencias: pago en MP sin pedido, monto distinto, duplicados.
- Pedidos `unknown` o `needs_review` con pago aprobado se informan para revisión. La conciliación no llama `markPaid` ni `completePreference` y no pisa el compare-and-set de A.
- Un `reserved` vencido (TTL 30 s) que tenga pago en MP se reporta como anomalía `reserved_expired`.
- Un pago con `live_mode` ausente o `null` se marca `needs_review` (`review: live_mode_missing`); no se trata como `false`.
- Las respuestas JSON de `payments/search` se leen por stream con `readJsonLimited` y tope de 64 KiB.
- Sobre MP solo hay GET: no crea reportes ni reembolsos. El resumen de cada corrida se escribe en la tabla `reconciliations` de PayLedger.
- Informe sin PII: ids, montos y estados.
- Repetir la corrida del mismo día reemplaza el resumen (`report_id`); no duplica efectos.
- `scheduled` y el POST admin no corren con `PAYMENTS_MODE=off`. `wrangler.toml` no declara `[triggers]`.
- CI de este PR apilado: `pull_request.branches` incluye `cursor/pay-mp-checkout-ce6c` para que Actions corra mientras la base es PR A.
