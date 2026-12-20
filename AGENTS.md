# AGENTS.md — Flujo de Agentes y Deploy para `vientonorte.io`

## 1. Contexto del Proyecto
- **Sitio / Repo:** `vientonorte/mi-portafolio` (desplegado en `https://vientonorte.io/` vía GitHub Pages desde `main`, tras `CI` en verde).
- **DNS y borde:** Cloudflare DNS (sin backend en GitHub Pages).
- **Estándares obligatorios:**
  - **UI / Diseño:** Mobile-first, diseño atómico, sin pure black (`#000`) ni pure white (`#FFF`).
  - **Accesibilidad:** Cumplimiento estricto **WCAG 2.2 AA**.
  - **Privacidad / Legal:** Privacy-by-design conforme a **Ley N° 21.719 (Chile)**.
  - **Código:** Zero-dependency siempre que sea posible.

---

## 2. Stack de Agentes y Roles
- **Agente Local (Qwen en Ollama — `qwen2.5-coder`, solo localhost):**
  - Edición de HTML/CSS/JS/TSX en worktrees o ramas del repo `mi-portafolio`.
  - Validación de accesibilidad, etiquetas semánticas, contraste y limpieza de dependencias.
  - Generación de commits y diffs pequeños, legibles y listos para revisión.
- **OpenBot (orquestación local M5):**
  - Ejecución de tareas programadas o bajo demanda sobre el workspace local.
  - Separación estricta entre la carpeta del sitio (`mi-portafolio` / worktrees) y las herramientas externas (`tools/`).
- **Revisión (Grok / agentes VN):**
  - Contraste de copy comercial/técnico, revisión SEO/competencia, revisión de seguridad (**Hackdr**) y validación técnica (**Tech Lead**) antes de `main`.

---

## 3. Regla de Oro: Aislamiento del Repositorio
**NUNCA** instalar ni commitear motores de agentes, servidores MCP, bases de datos o credenciales dentro del repositorio `mi-portafolio`.

### Estructura de carpetas recomendada en este Mac
```text
~/Library/Mobile Documents/com~apple~CloudDocs/Documents/GitHub/
└── mi-portafolio/               # Repo principal (solo código fuente del sitio)

/Users/ro/Developer/viento-norte/
├── worktrees/                   # Worktrees por rama (sin archivos privados)
└── tools/                       # Proyectos externos aislados (NO subidos al repo web)
    ├── sellbird/                # Prospección B2B (con .env y data/ ignorados)
    ├── open-seo/                # Docker local + MCP server (DataForSEO)
    └── cap-plugins/             # Plugins/MCP para grabaciones UX con Cap
```

### Qué SÍ puede entrar al repo `mi-portafolio`
- Código fuente de la app (Vite/React/TypeScript), estilos y activos optimizados.
- Enlace o embed ligero de Cal.com (para agendar reuniones).
- Páginas de oferta, accesibilidad, política de privacidad y canal de baja/contacto.
- Scripts de analítica verificados con **Ley N° 21.719** y consentimiento cuando aplique.

### Qué NO debe entrar jamás al repo `mi-portafolio`
- Archivos `.env`, API keys (DataForSEO, SMTP, Fintoc, tokens de GitHub o Cloudflare).
- `sellbird.local.yaml`, bases de leads, listas de exclusión o `product_knowledge.md` privado.
- Builds de Docker, Node.js pesados o binarios de VoiceStudio/Cap.

---

## 4. Integraciones MCP / Herramientas Externas
- **OpenSEO (`every-app/open-seo`):**
  - Uso: auditorías SEO, palabras clave y análisis técnico para `vientonorte.io`.
  - Salida esperada: lista de mejoras en texto/Markdown (títulos, meta descriptions, estructura `h1-h3`, enlaces internos) para aplicar sobre las vistas del sitio.
- **Cap (`CapSoftware/cap-plugins`):**
  - Uso: generar o enlazar demos cortas y auditorías UX grabadas en local.
  - Salida esperada: URL compartible para propuestas o correos, sin subir videos pesados al repo.
- **Sellbird (`ethanplusai/sellbird`):**
  - Uso: prospección B2B fuera del repo del sitio.
  - Regla: usar subdominio/buzón dedicado con SPF, DKIM y DMARC configurados en Cloudflare y mantener `require_approval` activo. En el flujo actual de Viento Norte, el correo saliente se deja en borrador salvo aprobación explícita del Decider.

---

## 5. Checklist de Pre-Deploy (Ejecutar antes de mergear a `main`)
1. **Verificar secretos:** confirmar que no existen `.env`, tokens ni claves en `git status` / `git diff`.
2. **Verificar rutas y activos:** enlaces internos válidos, imágenes optimizadas y sin rutas locales absolutas (`/Users/...`).
3. **Gates técnicos locales:**
   ```bash
   npm run type-check
   npm test
   npm run qa:nav
   npx vite build
   ```
4. **Verificar accesibilidad (WCAG 2.2 AA):** contraste correcto (sin `#000` ni `#FFF` puros), `alt` en imágenes, labels en formularios y foco visible.
5. **Verificar privacidad (Ley N° 21.719):** avisos de privacidad visibles y cero trackers/cookies no declarados.
6. **Rama, PR y Deploy:**
   ```bash
   git status
   git diff --stat
   git add AGENTS.md
   git commit -m "docs: add AGENTS.md workflow and deploy checklist"
   git push -u origin <rama>
   ```
   - Mergear a `main` solo con autorización explícita del Decider (Rö).
   - Confirmar en GitHub → **Actions** que `CI` y `Deploy to GitHub Pages` finalicen en verde y comprobar `https://vientonorte.io` en ventana incógnito.

---

## 6. Reglas de Respuesta para Agente Local (Qwen)
- Responde en español, directo y sin relleno.
- Antes de modificar más de un archivo, muestra el plan de cambios en máximo 3 viñetas.
- Si una tarea pide tocar DNS, correos de salida, API keys o archivos fuera del repositorio web, detente y pide confirmación explícita.
- Entrega siempre código completo o diffs limpios sin introducir librerías externas innecesarias.
