# Worker Viento Norte — contacto, APIs, MCP, admin

Relay de contacto **y** capa de negocio del kick-off: catálogo, leads, agenda, diagnósticos, MCP y panel.

Contrato: [`docs/API-KICKOFF.md`](../docs/API-KICKOFF.md).

# Contact relay — mi-portafolio

Reenvía el formulario de contacto al inbox de VN **sin publicar** la dirección de destino en el sitio. Esa dirección es la que está en `allowed_destination_addresses` del binding `EMAIL` (`wrangler.toml`) y que debe coincidir con el secret `CONTACT_INBOX`.

## Arquitectura

| Capa | Qué ve el visitante | Qué recibes tú |
|------|---------------------|----------------|
| Sitio | `contacto@vientonorte.cl` | — |
| **Formulario → Worker** (único canal desde 13-oct-2026) | `fetch` a `/api/contact` | Lead en KV + aviso por Cloudflare Email (binding `EMAIL`) a `CONTACT_INBOX` con `Reply-To` del visitante |
| Email Routing (opcional) | mailto al alias | Reenvío directo a Gmail |

## Setup (una vez)

### 1. Email Routing — alias público → Gmail

En Cloudflare Dashboard → **Email** → **Email Routing** (zona `vientonorte.cl`):

1. Verificar destino: la dirección configurada en `allowed_destination_addresses` / secret `CONTACT_INBOX`
2. Crear dirección: `contacto@vientonorte.cl` → reenviar a Gmail

### 2. Email Sending — dominio para enviar desde el Worker

**Requisito:** la zona `vientonorte.cl` debe existir en tu cuenta Cloudflare.

```bash
npx wrangler email sending enable vientonorte.cl
```

Sin binding `EMAIL` (o si falla), el lead igual queda en KV y la respuesta lleva `emailed:false`.
FormSubmit salió del worker y del navegador (13-oct-2026).

### 3. Secretos del Worker

```bash
cd worker
npm ci
# CONTACT_INBOX es secret. El valor y el orden (var vieja vs secret) están en DEPLOY.md.
# No pegar el inbox en el repo, en el chat ni en un PR.
npx --no-install wrangler secret put CONTACT_INBOX

# Único deploy canónico — solo humano, por orden del TL (nunca -c):
npx --no-install wrangler deploy --keep-vars
```

URL prod: `https://contact.vientonorte.io/api/contact`

### 4. CORS local

Producción y `[env.qa]` no incluyen `localhost` ni `127.0.0.1` en `ALLOWED_ORIGIN`. En `wrangler dev` el worker corre en loopback y acepta esos orígenes locales, sin mezclarlos con la lista de producción.

## Envío de correo

Solo Cloudflare Email (binding `EMAIL`). No hay FormSubmit ni otro relay de terceros.
Runbook completo del sitio: [`docs/CONTACT_AND_PRIVACY.md`](../docs/CONTACT_AND_PRIVACY.md)

## POST /api/leads (H3)

Herramienta de agentes; el formulario del sitio usa `/api/contact`. Desde el Sprint 4:

- **Origin obligatorio** y dentro de `ALLOWED_ORIGIN` (lista exacta; sin Origin, o `localhost` fuera de la lista → `403`, sin KV ni GA4 MP). Un cliente no-navegador puede falsear `Origin`: por eso va junto al límite.
- **Límite por IP** (Durable Object SQLite, IP hasheada; solo `CF-Connecting-IP`): `LEADS_RATE_LIMIT` (default 5) por `LEADS_RATE_WINDOW_SEC` (default 600 s) → `429` + `Retry-After`, sin lead nuevo ni evento MP. Contador aparte del de `/api/contact`.
- `intent` pasa por `stripControl` (A6; en `/api/contact` también `name` y `source`).
- **Tope de body:** 16 KiB (`MAX_PUBLIC_BODY_BYTES`). Un body mayor responde `413`, con `Content-Length` o sin esa cabecera (se mide el tamaño real por flujo). No se guarda ni se envía nada.

## Escrituras públicas · límite por IP y tope de body

`POST /api/booking`, `/api/diagnostico` y `/api/demo/heat` aplican límite por IP **antes** de leer el body. Al superarlo responden `429` + `Retry-After`, sin guardar registros ni enviar correos. Booking y diagnóstico cuentan en el Durable Object SQLite (IP hasheada). Demo/heat usa un contador **en memoria por instancia**, con tamaño acotado (`DEMO_HEAT_MEMORY_MAX_KEYS`, default 2048): el cupo no escribe en `ADMIN_KV` ni en `RATE_LIMIT_KV`.

| Ruta | Variable | Default | Dónde cuenta |
|------|----------|---------|--------------|
| `/api/contact` | `CONTACT_RATE_LIMIT` / `CONTACT_RATE_WINDOW_SEC` | 5 / 600 s | Durable Object |
| `/api/leads` | `LEADS_RATE_LIMIT` / `LEADS_RATE_WINDOW_SEC` | 5 / 600 s | Durable Object |
| `/api/booking` (público) | `BOOKING_RATE_LIMIT` / `BOOKING_RATE_WINDOW_SEC` | 5 / 600 s | Durable Object |
| `/api/diagnostico` | `DIAGNOSTICO_RATE_LIMIT` / `DIAGNOSTICO_RATE_WINDOW_SEC` | 5 / 600 s | Durable Object |
| `/api/demo/heat` | `DEMO_HEAT_RATE_LIMIT` / `DEMO_HEAT_RATE_WINDOW_SEC` | 400 / 600 s | memoria por instancia |

El umbral de demo/heat es más alto porque el cliente agrupa eventos y envía del orden de un POST cada 1,8 s; una sesión normal de varios minutos no debe recibir `429`. El dato de calor se agrupa en memoria del aislado y se escribe en KV con un presupuesto diario de 100 (ver [`RATE-LIMIT.md`](RATE-LIMIT.md)). Si falta, falla o vence el Durable Object, los formularios usan respaldo en memoria, el arranque admin pasa al contador KV y la demo no persiste eventos.

`/api/contact`, `/api/leads`, `/api/booking`, `/api/diagnostico` y `/api/demo/heat` comparten el tope de body de 16 KiB.

El puente de Calendar (`eventId` + `X-VN-BOOKING-KEY`) se reconoce por la clave **antes** de leer el body y no consume el cupo público. Incluir `eventId` sin una clave válida no evita el límite. El puente sigue sujeto al tope de 16 KiB. Un booking público sin esa cabecera no genera el aviso de clave del puente ausente.

Un booking duplicado (mismo `eventId`) actualiza el registro guardado y responde solo `id`, `status` y `calendarUrl`. El puente de Calendar no lee otros campos de esa respuesta.

`POST /api/leads`, `/api/booking` y `/api/diagnostico` responden `400` si el body JSON es `null`.

## MCP · clave, body y batch

La escritura MCP compara `X-VN-API-KEY` o `Authorization: Bearer` en tiempo constante. Clave incorrecta o ausente no concede escritura.

| Tope | Valor | Si se supera |
|------|-------|----------------|
| Body JSON-RPC | 32 KiB (`MAX_MCP_BODY_BYTES`) | `413`, no se ejecuta ninguna llamada |
| Llamadas por batch | 10 (`MAX_MCP_BATCH_CALLS`) | `400`, no se ejecuta ninguna llamada |

Las peticiones dentro de esos topes siguen funcionando.

Efecto real recién con el deploy del worker (requiere OK explícito de Rö).

## Mercado Pago (sandbox, PR A)

`PAYMENTS_MODE` queda en `off`. Checkout: `POST /api/pay/checkout` (solo admin). Config: `GET /api/pay/config`. Conciliación R4: `POST /api/admin/pay/mp/reconcile` lee MP y escribe el resumen en `reconciliations`; con modo `off` no ejecuta. Detalle, secrets y rollback: [`PAY-MP.md`](PAY-MP.md).

## QA

```bash
# Solo contra el worker qa (ver QA-E2E.md), nunca contra prod con un email real.
curl -X POST https://mi-portafolio-contact-qa.vientonorte.workers.dev/api/contact \
  -H "Origin: https://vientonorte.github.io" \
  -H "Content-Type: application/json" \
  -d '{"name":"QA Test","email":"qa@vientonorte.io","message":"Mensaje de prueba del relay."}'
```

Debe llegar al inbox configurado (`CONTACT_INBOX`) con asunto `VN · mensaje de QA Test`.

> Las pruebas E2E **no** van contra prod ni con un email real de visitante. Usar el entorno `qa`
> (worker `mi-portafolio-contact-qa`, solo puede enviar a `qa@vientonorte.io`): ver [`QA-E2E.md`](QA-E2E.md).

---

## Admin de fotos (privado)

Ruta del sitio (interna, no enviar a clientes): `https://vientonorte.io/#/admin/fotos`

Solo el usuario GitHub **`vientonorte`** puede entrar. Flujo:

1. **GitHub OAuth** — primera vez o para registrar passkey
2. **Passkey (WebAuthn)** — entradas siguientes sin GitHub
3. Subir/reemplazar imágenes → **R2** + manifest en **KV**
4. El sitio público lee overrides en `GET /api/images/manifest`

### Recursos Cloudflare (una vez)

```bash
cd worker
npx wrangler kv namespace create ADMIN_KV
npx wrangler r2 bucket create mi-portafolio-images
# Copiar el id de KV a wrangler.toml → [[kv_namespaces]].id

# Habilitar acceso público al bucket R2 y pegar URL en wrangler.toml:
# R2_PUBLIC_BASE = "https://pub-xxxx.r2.dev"
```

### GitHub OAuth App

1. GitHub → Settings → Developer settings → OAuth App
2. Homepage: `https://vientonorte.io/`
3. Callback: `https://contact.vientonorte.io/api/admin/auth/github/callback`

```bash
npx --no-install wrangler secret put SESSION_SECRET      # openssl rand -base64 32
npx --no-install wrangler secret put GITHUB_CLIENT_ID
npx --no-install wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler deploy
```

### Catálogo editable

Las fotos listadas coinciden con `public/images/**` y `profile-photo.jpg` (ver `src/data/image-registry.ts`).