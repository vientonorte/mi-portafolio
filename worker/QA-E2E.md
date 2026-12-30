# QA E2E — worker de contacto, entorno `qa`

**Worker:** `mi-portafolio-contact-qa` (`[env.qa]` en `wrangler.toml`)
**URL:** `https://mi-portafolio-contact-qa.vientonorte.workers.dev/api/contact` (sin custom domain, sin rutas)

Este archivo no despliega nada. Reglas:

- Todo E2E del worker va al entorno `qa`. Nunca contra `contact.vientonorte.io` ni contra el `workers.dev` de prod.
- Todo correo de prueba va a `qa@vientonorte.io`: es el único destino que el binding `EMAIL` de qa permite
  (`allowed_destination_addresses`), tanto para el aviso como para la confirmación al "visitante".
- Deploy de qa: solo M5, con OK de Rö en el chat de M5 y el bloque QA.

## Qué garantiza `[env.qa]`

| Tema | qa | prod |
|------|----|--------------------|
| Nombre | `mi-portafolio-contact-qa` | `mi-portafolio-contact` |
| Rutas | ninguna (`routes = []`, solo workers.dev) | `contact.vientonorte.io` |
| workers.dev / preview URLs | `workers_dev = true`, `preview_urls = false` | `workers_dev = false`, `preview_urls = false` |
| KV `ADMIN_KV` | namespace propio de qa | namespace de prod |
| Durable Object `RATE_LIMIT_DO` | namespace SQLite del worker qa | namespace SQLite de prod (no se comparte) |
| R2 `IMAGES_BUCKET` | no existe (panel de fotos no disponible en qa) | bucket de prod |
| `EMAIL` destino | solo `qa@vientonorte.io` | la allowlist actual de `wrangler.toml` |
| `EMAIL` origen | solo `contacto@vientonorte.io` | igual |
| `EMAIL_LEADS` | no existe (sin allowlist de destino permitiría cualquier destinatario) | no existe |
| `CONTACT_INBOX` | secret de qa = `qa@vientonorte.io` | secret de prod |

Wrangler no deja que `env.qa` herede `vars`, KV, R2 ni `send_email`: están repetidos en el toml (menos R2 y `EMAIL_LEADS`, a propósito).
Wrangler avisa «`r2_buckets` exists at the top level, but not on `env.qa`»: es esperado.

## Prerrequisitos (los hace Rö / M5, no este PR)

1. Crear el KV de qa y pegar el id en `[[env.qa.kv_namespaces]]` (hoy es un placeholder `REPLACE_WITH_QA_KV_NAMESPACE_ID`):
   `cd worker && npx --no-install wrangler kv namespace create ADMIN_KV --env qa`
2. Rö escribe el secret de qa (valor: `qa@vientonorte.io`):
   `cd worker && npx --no-install wrangler secret put CONTACT_INBOX --env qa`
3. Con OK de Rö en el chat de M5, M5 despliega desde `main` con CI verde:
   `cd worker && npm ci && npx --no-install wrangler deploy --env qa --keep-vars`
4. Prueba previa sin red: `cd worker && npx --no-install wrangler deploy --dry-run --env qa` (debe listar `env.EMAIL (qa@vientonorte.io - senders: contacto@vientonorte.io)`).

## Caso 1 — contacto, visitante = `qa@vientonorte.io`

```bash
QA_URL=https://mi-portafolio-contact-qa.vientonorte.workers.dev
curl -sS -i -X POST "$QA_URL/api/contact" \
  -H "Origin: https://vientonorte.github.io" \
  -H "Content-Type: application/json" \
  -d '{"name":"QA E2E","email":"qa@vientonorte.io","message":"E2E env qa — mensaje de prueba del relay.","consent":true,"formStartedAt":'"$(( $(date +%s%3N) - 5000 ))"'}'
```

Esperado:

- HTTP 200, cuerpo `{"ok":true,"leadId":"...","emailed":true}`.
- **Aviso al inbox**: 1 correo en `qa@vientonorte.io` con asunto `VN · mensaje de QA E2E`, `From: Viento Norte <contacto@vientonorte.io>`, `Reply-To: qa@vientonorte.io`.
- **Confirmación al visitante**: 1 correo en `qa@vientonorte.io` (el visitante es qa@), `From`/`Reply-To` = `contacto@vientonorte.io`.
- Total: 2 correos, ambos en `qa@vientonorte.io`. Ninguno en otro inbox.
- El lead queda en el KV de qa (no en el de prod).

(Si el payload actual del formulario pide otros campos, copiar el que usa `src/__tests__/contact-email-first.test.js`; el mínimo es nombre, email, mensaje.)

## Caso 2 — la allowlist bloquea otros destinos

Con visitante distinto de `qa@` el aviso igual llega a `qa@`, pero la confirmación al visitante debe fallar con `E_RECIPIENT_NOT_ALLOWED` en los logs (no se entrega). **No hacer esta prueba con una dirección real de un tercero**: usar una dirección inventada de un dominio de pruebas (`visitante@example.invalid`).

## Caso 3 — anti-bot (opcional)

- Honeypot (`_gotcha` lleno) → respuesta OK sin correo.
- `formStartedAt` de hace < 3 s → rechazado (`CONTACT_MIN_FILL_MS`).
- Más de 5 envíos en 10 min desde la misma IP → 429. (No repetir el Caso 1 más de 5 veces seguidas.)

## Evidencia a recoger (sin PII)

- Salida del `curl -i` (status + JSON) con la hora.
- Headers completos (`From`, `To`, `Reply-To`, `Subject`, `Message-ID`) de los 2 correos en `qa@`, sin cuerpos de terceros.
- `wrangler deploy --dry-run --env qa` mostrando el binding `EMAIL`.
- `wrangler tail mi-portafolio-contact-qa` (o Workers Logs) durante el caso 1: sin errores `E_RECIPIENT_NOT_ALLOWED` para qa@.
- Confirmación de que prod no se tocó: `wrangler deployments list` de `mi-portafolio-contact` sin versión nueva.
- Hash (sha256) de cualquier dato personal que se necesite citar; no pegar direcciones personales ni teléfonos.

## Tests sin red

`npm test` en la raíz (proyecto `worker`: `worker/src/__tests__`) y `npm ci --legacy-peer-deps && npm test` en `worker/integration` (Miniflare). Ninguno toca Cloudflare.
