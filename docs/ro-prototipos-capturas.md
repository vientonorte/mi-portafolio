# ro · Prototipos de trayectoria: capturas

Sección `#prototipos-carrera` de `ro.vientonorte.io` (`src/components/organisms/CareerPrototypes.tsx`, datos en `src/data/career-prototypes.ts`).
Trabajo **anterior a Viento Norte**. Los casos de clientes de VN siguen en «Casos Viento Norte».

Reglas (PO + Rö, 2-dic-2026): sin enlaces ni embeds de Figma (`NAVIGABLE_PROTOTYPES` sigue vacío), solo cifras con fuente,
año solo con fuente, timeline sin cambios, TodoClick y Terramar anonimizados. Cada captura se revisó a mano (ver abajo) y se
genera con `scripts/ro-prototipos-capturas.py` (recorte y relleno plano deterministas, Pillow). Los PNG crudos de Figma no se versionan.

Revisión por captura: sin rostros ni fotos de personas, sin nombres ni correos de terceros, sin datos reales de clientes, precios
ligados a una persona, direcciones ni documentos de identidad, sin marcas de competidores.

| Archivo | Fuente | Acción | Por qué pasa |
|---|---|---|---|
| `a1-sura-onboarding` | repo `sura/ria-onboarding.png` | recorte al portátil; transparencia → blanco | formulario vacío, sin datos de clientes ni de usuarios |
| `b1-transvip-system-design` | repo `cases/transvip/system-design-proposito.png` | solo reducción | lámina de propósito con el logo del cliente; sin personas ni datos. No es el nodo `35:49905` |
| `c1-karri-calculadora` | Figma «Prototipo Shopper Karri», `10:4415` | ninguna | wireframe con campos vacíos y montos de relleno; sin nombres. No se usa la pantalla de carga de cédula |
| `c3-karri-menu` | Figma «Prototipo Shopper Karri», `18:20183` | recorte a la pantalla; **relleno plano** sobre el nombre de ejemplo | queda el menú sin nombre |
| `c3-karri-capacitacion` | Figma «Prototipo Shopper Karri», `10:2160` | recorte a la primera pantalla; **relleno plano** sobre el nombre de ejemplo | lista de cursos sin nombre. Se descartó la pantalla de documentos de la misma sección (foto de una persona y campo de cédula) |
| `c4-karri-okrs` | repo `karri/okrs-board.png` | recorte de márgenes; **relleno plano** sobre los 3 nombres de responsable | tablero sin nombres del equipo |
| `d1-claro-tienda-equipos` | repo `cases/claro/tienda-equipos-screen.png` | solo reducción | catálogo de ejemplo; marcas de teléfonos, sin personas |
| `d1-claro-tienda-mobile` | Figma «Prueba de Conceptos», `1454:14504` | recorte a la pantalla móvil | catálogo de ejemplo; marcas de teléfonos, sin personas |
| `d2-claro-carrito-mobile` | repo `vn-assets/claro-portal-carrito.png` | recorte (se quita el bloque de un tercero) | carrito de ejemplo; sin datos de cliente |
| `d3-claro-comparador` | repo `vn-assets/claro-tienda-comparar.png` | recorte: se quita la barra superior con una dirección de tienda | comparador de ejemplo; sin dirección ni personas |
| `f1-avem-hero`, `f1-avem-plataforma` | Figma «AVEM Prototipo Landing Page», `5:104` | dos recortes; se descarta el pie con correos, teléfono y dirección | logo y fotos de maquinaria; sin personas ni contactos |
| `h1-vecinal-onboarding`, `h1-vecinal-categorias` | Figma «Prueba de Conceptos», `430:168` | dos recortes | fotos aéreas y de archivo, sin personas; datos de ejemplo |
| `h2-landing-ecommerce` | Figma «Prueba de Conceptos», `1801:15734` | recorte bajo la barra de título; **relleno plano** sobre 4 líneas con nombres de ejemplo | sin marca del cliente, sin créditos, sin personas |
| `h3-pedidos-inicio`, `h3-pedidos-detalle` | Figma «Prueba de Conceptos», `2405:17318`, `2405:17181` | ninguna | fotos de platos, sin personas. Se descartó la pantalla del pedido (nombres de ejemplo) |
| `a5-sura-sistema-diseno` | repo `sura/component-pipeline.png` | solo reducción | sin personas ni datos de terceros |
| `a6-sura-analisis-dei` | repo `sura/ia-automation-dashboard.png` | solo reducción | pantalla inicial sin documentos cargados; sin personas ni datos |
| `a9-sura-celula-evolutiva` | repo `sura/celula-evolutiva-flow.png` | solo reducción | solo roles del equipo; sin nombres de personas |
| `b3-transvip-reserva-desktop` | repo `transvip/app-desktop.png` | solo reducción; transparencia → blanco | sin personas ni datos de terceros |
| `b3-transvip-reserva-mobile` | repo `transvip/app-mobile.png` | recorte a la pantalla, sin la cabecera que muestra el avatar | sin foto de perfil ni datos de pasajeros |
| `b4-transvip-flujo-reserva` | repo `sura/booking-flowchart.png` | recorte del título con el identificador interno | diagrama sin personas ni datos de pasajeros |
| `c5-karri-registro-shopper` | repo `vn-assets/karri-shopper-onboarding.png` | recorte a la pantalla de registro, sin la foto superior | formulario vacío; se quitó la foto de una persona y no se usa la pantalla de documentos |
| `d4-claro-internet-satelital` | repo `vn-assets/claro-portal-mobile.jpg` | ninguna | texto de ejemplo e imágenes sin personas ni datos de clientes |
| `f2-avex-landing` | repo `vn-assets/avex-mobile.png` | solo reducción | sin personas ni datos de terceros |
| `f3-ava-alertas` | repo `vn-assets/ava-alertas.png` | solo reducción | contactos genéricos «Persona»; ilustraciones, sin fotos de personas |
| `f4-valuesite-sitio-mobile` | repo `vn-assets/valuesite-mobile.png` | solo reducción | sin personas ni datos de terceros |

## Ampliación (2027-01-01)

Rö decidió el 2027-01-01 a las 21:30 CL incluir todos los prototipos disponibles. Se agregaron 10 prototipos de trayectoria (11 capturas), con el mismo patrón.
No se agregan: proyectos sin captura disponible en el repo; Walmart (piezas de correo, de baja resolución); portadas de Maraña (con fotos de personas) y Pareti, ya presentes en el timeline;
MASCOTAPP, limitado a /qa/ por scripts/check-prod-no-mascotapp.sh; ni casos y productos de Viento Norte, que ya están en sus propias secciones de ro.
Cuando no hay fuente del rol específico o del año, el campo se omite.

## Gates

- `npm run qa:ro` (`scripts/check-dist-ro.mjs`): además de lo de #407, `checkCareerPrototypes` exige en `dist-ro/index.html` la sección con
  al menos 12 capturas, cada una con `alt`, ancho y alto, archivo existente en `images/ro-prototipos/*.webp`, sin Figma y sin cifras sin fuente.
- `qa:ro` y `qa:no-third-party-names`: `scripts/ro-denied-names.json` pasa de 9 a 16 entradas (solo hashes) con los nombres de terceros
  del inventario de Figma. `MIN_DENIED_ENTRIES` sube a 16.
- Tests: `src/__tests__/data/career-prototypes.test.ts`, `src/__tests__/components/CareerPrototypes.test.tsx`,
  `src/__tests__/ro/ro-career-prototypes-gate.test.ts`.
