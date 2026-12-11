# Ambiente QA y QA automático — Viento Norte FO

> Sprint 5 · `ci/qa-automation` · Trello: https://trello.com/c/965njTps
> QA lo ejecutan y cierran agentes + modelos locales con estos checks; no se espera validación humana en `/qa/`.

## 1. `/qa/` (https://vientonorte.io/qa/)

SPA de prueba multi-dispositivo, con banner ámbar **QA · no producción**, `noindex, nofollow` en todo HTML y
`robots.txt` con `Disallow: /`.

| URL | Uso |
|-----|-----|
| https://vientonorte.io/qa/ | Home en QA (mismo commit que prod tras cada deploy) |
| https://vientonorte.io/qa/QA-SOURCE.txt | Qué commit sirve `/qa/` |
| https://vientonorte.io/ | Producción |

### Cómo se publica (`.github/workflows/deploy-qa.yml`)

```text
«Deploy to GitHub Pages» termina en verde sobre main   (workflow_run, auto-sync)
  o push a preview/qa                                   (rama explícita de pruebas)
  o workflow_dispatch                                   (re-sync manual)
  → checkout del MISMO sha que se desplegó en prod
  → vite build  base=/qa/  VITE_APP_ENV=qa  (IDs de medición vacíos)
  → guardas: bundle sin IDs · sin placeholders · noindex
  → qa/QA-SOURCE.txt  (sha, ref, timestamp UTC)
  → push dist → hub vientonorte.github.io/qa/
```

- Ya no hay `preview/**`: ~35 ramas `preview/*` podían pisar `/qa/`. Solo `preview/qa` publica fuera de main.
- `QA-SOURCE.txt` trae **solo** `sha=`, `ref=` y `timestamp=` (UTC). Sin PII ni secretos. No entra al sitemap
  (el generador solo lista `index.html`; el workflow lo comprueba).
- Así `/qa/` queda siempre igual a `main` después de cada merge + deploy (regla DevOps del 4-dic).

## 2. Criterio de variables GTM / GA4 / Ads

| Dónde | `VITE_GTM_ID` | `VITE_GA_MEASUREMENT_ID` | Ads / Umami |
|-------|---------------|--------------------------|-------------|
| Producción (`deploy.yml`) | secret real | secret real | como hoy |
| `/qa/` (`deploy-qa.yml`) | `""` | `""` | `""` |
| CI (todos los jobs) | `""` | `""` | `""` |
| CI · job aislado **QA consentimiento (red aislada)** | `GTM-TESTTEST` (id de prueba) | `""` | `""` |
| Lighthouse / QA report | `""` | `""` | `""` |

- `/qa/` no ensucia Ads ni GA4: el bundle no trae IDs (guarda en el workflow) y el smoke en vivo verifica que al
  aceptar cookies en `/qa/` no se intenta ninguna petición a Google.
- Además, el `host-guard` (#432, `src/vn-core/analytics/host-guard.ts`) impide inicializar GTM/gtag fuera de
  `vientonorte.io`, `www.` y `ro.` (nada sale desde `localhost` / `127.0.0.1`).

## 3. Pipeline de QA automático

| Qué | Dónde | Cuándo | Bloquea |
|-----|-------|--------|---------|
| Rutas, prototipos, e2e (Playwright) | `ci.yml` · QA rutas | PR + main | sí |
| Consentimiento: banner, `page_location`, red en Chromium/WebKit/Firefox | `ci.yml` · QA consentimiento (red aislada) | PR + main | sí |
| Enlaces internos rotos en `dist` | `qa-report.yml` · `scripts/qa-links.mjs` | PR | sí |
| axe WCAG A/AA en **todas** las rutas del sitemap | `qa-report.yml` · `scripts/qa-axe-sitemap.mjs` | PR | sí (nuevas critical/serious) |
| Capturas 1280 / 390 px de las 5 rutas clave | `qa-report.yml` · `scripts/qa-visual.mjs` | PR | si una ruta no responde |
| Lighthouse en `/`, `/servicios/`, `/campo/`, `/privacidad/`, `/sobre-mi/` | `lighthouse.yml` | PR | a11y < 0.85 |
| Comentario único `<!-- vn-qa-report -->` | `qa-report.yml` · `scripts/qa/qa-report.mjs` | PR | no |
| Smoke en vivo (solo lectura) prod y `/qa/` | `smoke-live.yml` · `scripts/qa-smoke-live.mjs` | tras cada deploy | abre/actualiza 1 issue |

### Reglas de red (todos los scripts)

- Google (GTM, GA4, Ads, DoubleClick) y Umami se **interceptan y abortan** en Playwright: 0 hits reales.
- `serviceWorkers: 'block'` en todos los contextos.
- `/api/leads` nunca se llama; el smoke en vivo aborta y falla ante cualquier `POST` o petición a `/api/leads`.

### `scripts/qa-consent-network.mjs` (complementa, no duplica)

- `e2e-consent-banner.mjs`: Consent Mode v2, banner, layout, axe del aviso (Chromium, gtm.js con stub).
- `e2e-page-location-gtm.mjs`: `set page_location` antes de `gtm.js` y saneo de PII (Chromium).
- `qa-consent-network.mjs`: solo red, en 3 navegadores. Abre `http://vientonorte.io` servido desde el build
  (host permitido por #432) y comprueba: host-guard en `127.0.0.1` = 0 intentos; antes de elegir = 0;
  rechazar = 0 intentos y 0 `page_view`; aceptar = intento de `gtm.js` (abortado) y exactamente 1 `page_view`.

### axe: deuda conocida (trinquete)

`scripts/qa/axe-baseline.json` lista las violaciones (ruta + regla) que ya existían al crear el pipeline. Se
reportan como aviso y no bloquean; cualquier violación **nueva** critical/serious bloquea. El baseline solo se
achica: al arreglar una, el reporte pide borrar la entrada.

### Artifacts

Retención corta (`retention-days: 7`), nunca storage público: `qa-visual` (capturas), `qa-results` (JSON del
reporte), `lighthouse-report` (HTML/JSON de Lighthouse; `upload.target = filesystem`, sin
`temporary-public-storage`).

### Correr en local

```bash
npm run build && npx --yes serve@14.2.8 dist -l 4173 &
node scripts/qa-links.mjs dist
node scripts/qa-axe-sitemap.mjs http://127.0.0.1:4173
node scripts/qa-visual.mjs http://127.0.0.1:4173 qa-visual
# consentimiento: build con id de prueba
VITE_GTM_ID=GTM-TESTTEST npm run build && node scripts/qa-consent-network.mjs http://127.0.0.1:4173
# smoke en vivo (solo lectura)
node scripts/qa-smoke-live.mjs prod   # o qa
```

## 4. Subdominio `qa.vientonorte.io` (opcional)

Hoy el apex es GitHub Pages. Para el subdominio: `CNAME qa → vientonorte.github.io` y, en Cloudflare, redirect
`qa.vientonorte.io/*` → `https://vientonorte.io/qa/$1`. Mientras no haya DNS, usar siempre
**https://vientonorte.io/qa/**.

## Checklist VB

Ver [docs/VB-SOBRE-MI.md](./VB-SOBRE-MI.md).
