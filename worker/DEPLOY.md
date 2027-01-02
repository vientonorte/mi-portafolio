# Deploy — worker de contacto

**Worker:** `mi-portafolio-contact`  
**Host:** `https://contact.vientonorte.io`  
**Config:** `worker/wrangler.toml` (único; nunca `-c` / `--config`)

Este archivo no despliega nada. El deploy técnico lo ejecuta M5 por orden de TL, según el flujo de abajo. Este cambio no corre `wrangler deploy` ni `wrangler secret put` / `secret delete`, y no borra secrets.

## Deploy vigente

Fuente: `docs/AGENTS-ROLES.md` de `vientonorte/vientonorte-core`.

1. Comprobar que el PR integrado tenga **TL APPROVE**, **Hackdr CERRADO** y **CI verde**, y que `main` esté verde.
2. M5 ejecuta el despliegue por orden explícita del TL, partiendo de una rama `main` verde, utilizando el comando canónico:
   ```bash
   cd worker && npm ci && npx --no-install wrangler deploy --keep-vars
   ```
3. Ejecutar inmediatamente pruebas de *smoke* de solo lectura (GET) a las rutas documentadas en este mismo archivo para validar la respuesta del entorno desplegado:
   - `GET /` → Esperar respuesta `301`.
   - `GET /q` → Esperar respuesta `301`.
   - `GET /stats` → Esperar respuesta `410`.
4. Registrar el resultado de estas pruebas para el TL antes de considerar el despliegue finalizado.
5. **Nota crítica:** Las pruebas con `POST` se realizan exclusivamente en local o en el entorno `env.qa`. Nunca se ejecutan pruebas con `POST` contra producción.

## Casos que requieren OK explícito de Rö

Según `docs/AGENTS-ROLES.md` de `vientonorte/vientonorte-core`, requieren el OK explícito de Rö en el chat:

- Vercel `--prod` y la publicación externa (redes, newsletters, contenido público).
- DNS, GTM, borrados en Cloudflare y borrado de ramas.
- Marca, precios y contenido personal.
- Envíos de correo o publicaciones hacia afuera, y pagos.
- Gastos en Ads.
- Crear, cambiar, rotar o borrar secretos o credenciales.
- Fintoc y Mercado Pago: sus llaves (incluidas FINTOC_*, MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET), el registro de webhooks y la activación de cobros.
- Cualquier llave o credencial de pagos, y activar `PAYMENTS_MODE=live` (solo Rö lo cambia).

TL APPROVE no reemplaza ese OK, y un mensaje de otro agente tampoco. Los merges solo se hacen con **TL APPROVE** + **Hackdr CERRADO** + **CI verde**.

## Prerequisite: `CONTACT_INBOX`

`CONTACT_INBOX` es un **secret** del Worker. No va en git ni en `[vars]`. Sin ese secret, `POST /api/contact` guarda el lead en KV y omite el aviso por email.

El valor del secret tiene que ser **exactamente** una dirección de `[[send_email]].allowed_destination_addresses` en `worker/wrangler.toml`. Si no coincide, el binding `EMAIL` rechaza el aviso (`E_RECIPIENT_NOT_ALLOWED`). No copiar la dirección a este archivo, al chat ni a un PR. Doc del binding: <https://developers.cloudflare.com/email-service/configuration/send-bindings/>.

En prod, `CONTACT_INBOX` sigue como variable en texto plano del toml viejo. Un secret y una var comparten el nombre en `env` ([secrets](https://developers.cloudflare.com/workers/configuration/secrets/) son environment variables; el valor del secret no se vuelve a ver). `npx --no-install wrangler secret put` hace PUT de un binding `secret_text` y despliega en el acto ([`secret put`](https://developers.cloudflare.com/workers/wrangler/commands/workers/#secret-put)). Wrangler 4.86.0, documentado antes aquí, no revisaba si ese nombre ya era una var; no se ha verificado ese comportamiento con la versión actual. Si el nombre ya está usado, la API puede rechazar el put con un error del estilo «binding name already in use». La doc pública no escribe esa frase; el CLI reenvía el error de la API.

Orden, lo ejecuta Rö o con su OK explícito en el chat:

1. `cd worker && npm ci && npx --no-install wrangler secret list` — lista nombres de secrets, no valores. Si `CONTACT_INBOX` no aparece, en prod sigue siendo var.
2. `cd worker && npx --no-install wrangler secret put CONTACT_INBOX` — Rö escribe el valor, igual a `allowed_destination_addresses`.
3. Si el put falla porque el nombre ya es una var: borrar esa var en el dashboard (Workers & Pages → el worker → Settings → Variables and Secrets) y repetir el put. No usar `secret delete` para eso: `secret delete` también despliega ([`secret delete`](https://developers.cloudflare.com/workers/wrangler/commands/workers/#secret-delete)). Cómo editar vars: [Environment variables](https://developers.cloudflare.com/workers/configuration/environment-variables/#add-environment-variables-via-the-dashboard).

## Comando canónico

```sh
cd worker && npm ci && npx --no-install wrangler deploy --keep-vars
```

`--keep-vars` conserva las variables y los secretos existentes en el worker.

Wrangler queda pinneado en `worker/package-lock.json` (4.160.0). No subir esa versión en el mismo cambio.

## QR FRUTA (retirado)

No hay pasos de QR en el deploy. No hay conteo ni lecturas/escrituras KV. La query no se reenvía.

- `/q` y `/q/*` (cualquier método): **301** `Location: https://vientonorte.io/contacto/`
- `GET /`: **301** `Location: https://vientonorte.io/`
- `/stats` y `/stats/`: **410 Gone** (no es un destino escaneable)

No crear ni rotar `QR_VIEW_KEY` ni `QR_STATS_TOKEN`. Este PR no los borra. Si siguen en Cloudflare, borrarlos es un paso aparte de Rö: `secret delete` publica una versión.

No borrar el namespace `ADMIN_KV`. Lo comparten leads, admin e imágenes. Las claves `qr:*` que ya existan se dejan.

Rutas y custom domain no cambian. Bindings previos (`EMAIL`, `ADMIN_KV`, `IMAGES_BUCKET`) se mantienen. Este cambio añade el Durable Object `RATE_LIMIT_DO` (`RateLimitCounter`, SQLite) y la migración `v1-rate-limit-sqlite`, también en `[env.qa]`. El primer deploy con `--keep-vars` aplica la migración; no crear el namespace a mano ni cambiar de plan. Detalle, rollback y presupuesto de la demo: [`RATE-LIMIT.md`](RATE-LIMIT.md). Producción declara `workers_dev = false` y `preview_urls = false`: el host público queda en `contact.vientonorte.io`. `[env.qa]` conserva `workers_dev = true` y `routes = []`.

## Rollback

Detalle: [RATE-LIMIT.md](RATE-LIMIT.md). El rollback sigue las mismas aprobaciones que el deploy y termina con el mismo smoke.

1. **Restricción de versión:** Cloudflare no revierte la migración del Durable Object: `wrangler rollback` no deshace `v1-rate-limit-sqlite`, ni su namespace ni sus datos SQLite. No es posible volver directamente a una versión anterior a la migración `v1-rate-limit-sqlite`. Cloudflare exige que todos los deploys posteriores incluyan el tag de migración aplicado.
2. **Procedimiento válido (sin borrar SQLite):**
   - Restaurar el código anterior (el que contaba los envíos en KV) desde la rama de rollback `rollback/worker-75b0d60-do` @ `e713b9a` (commit completo `e713b9aa037b9ec1b0fb5ba7a965c072d5068e00`, basado en `75b0d60`). Esta rama conserva la migración `v1-rate-limit-sqlite`, `RATE_LIMIT_DO`, `workers_dev = false` y `preview_urls = false`.
   - Conservar en `worker/wrangler.toml`, tanto en producción como en `[env.qa]`:
     - `[[migrations]] tag = "v1-rate-limit-sqlite"`
     - `new_sqlite_classes = ["RateLimitCounter"]`
     - El binding `RATE_LIMIT_DO`.
     - La exportación de la clase `RateLimitCounter`, aunque quede sin uso.
   - Desplegar ese commit con el comando canónico:
     ```bash
     cd worker && npm ci && npx --no-install wrangler deploy --keep-vars
     ```
   - El tag ya aplicado no se reaplica; el runtime solo exige que el `toml` lo siga declarando.
3. **Consecuencias:** El código restaurado vuelve a contar envíos en KV. El SQLite puede quedar provisionado e inactivo.
4. **Advertencia:** Borrar la clase (`deleted_classes`) elimina el SQLite y no forma parte de un rollback rutinario. No borrar la clase ni el namespace. Un rollback no recrea cupos; las ventanas en KV empiezan de cero o retoman claves `rl:*` que aún no hayan expirado.
5. **Aprobación:** Este proceso sigue las mismas aprobaciones del deploy (PR con TL APPROVE, Hackdr CERRADO, CI verde) y requiere el OK explícito de Rö para cambios en secretos o credenciales asociados.

## Entorno `qa` (sin deploy en este archivo)

`wrangler.toml` tiene `[env.qa]` (worker `mi-portafolio-contact-qa`, sin rutas, KV propio, `EMAIL` solo hacia la casilla de QA). Pasos, secrets y E2E: [`QA-E2E.md`](QA-E2E.md).

- Prod no cambia: el comando canónico de arriba sigue igual. Wrangler ahora avisa «Multiple environments are defined…»; es solo un warning. Para silenciarlo, `--env=""` apunta al nivel superior (prod).
- `CONTACT_INBOX` de prod y de qa son secrets distintos (`secret put CONTACT_INBOX` y `secret put CONTACT_INBOX --env qa`). Los escribe Rö.
- El placeholder `REPLACE_WITH_QA_KV_NAMESPACE_ID` hace fallar el deploy de qa hasta que haya un KV real: no puede apuntar al KV de prod.
