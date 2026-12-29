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

URL prod: `https://mi-portafolio-contact.vientonorte.workers.dev/api/contact`

### 4. CORS local

Producción y `[env.qa]` no incluyen `localhost` ni `127.0.0.1` en `ALLOWED_ORIGIN`. En `wrangler dev` el worker corre en loopback y acepta esos orígenes locales, sin mezclarlos con la lista de producción.

## Envío de correo

Solo Cloudflare Email (binding `EMAIL`). No hay FormSubmit ni otro relay de terceros.
Runbook completo del sitio: [`docs/CONTACT_AND_PRIVACY.md`](../docs/CONTACT_AND_PRIVACY.md)

## POST /api/leads (H3)

Herramienta de agentes; el formulario del sitio usa `/api/contact`. Desde el Sprint 4:

- **Origin obligatorio** y dentro de `ALLOWED_ORIGIN` (lista exacta; sin Origin, o `localhost` fuera de la lista → `403`, sin KV ni GA4 MP). Un cliente no-navegador puede falsear `Origin`: por eso va junto al límite.
- **Límite por IP** (KV, IP hasheada, clave `rl:leads:`): `LEADS_RATE_LIMIT` (default 5) por `LEADS_RATE_WINDOW_SEC` (default 600 s) → `429` + `Retry-After`, sin lead nuevo ni evento MP. Contador aparte del de `/api/contact`.
- `intent` pasa por `stripControl` (A6; en `/api/contact` también `name` y `source`).

Efecto real recién con el deploy del worker (requiere OK explícito de Rö).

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
3. Callback: `https://mi-portafolio-contact.vientonorte.workers.dev/api/admin/auth/github/callback`

```bash
npx --no-install wrangler secret put SESSION_SECRET      # openssl rand -base64 32
npx --no-install wrangler secret put GITHUB_CLIENT_ID
npx --no-install wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler deploy
```

### Catálogo editable

Las fotos listadas coinciden con `public/images/**` y `profile-photo.jpg` (ver `src/data/image-registry.ts`).