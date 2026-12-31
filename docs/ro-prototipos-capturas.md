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

## Gates

- `npm run qa:ro` (`scripts/check-dist-ro.mjs`): además de lo de #407, `checkCareerPrototypes` exige en `dist-ro/index.html` la sección con
  al menos 12 capturas, cada una con `alt`, ancho y alto, archivo existente en `images/ro-prototipos/*.webp`, sin Figma y sin cifras sin fuente.
- `qa:ro` y `qa:no-third-party-names`: `scripts/ro-denied-names.json` pasa de 9 a 16 entradas (solo hashes) con los nombres de terceros
  del inventario de Figma. `MIN_DENIED_ENTRIES` sube a 16.
- Tests: `src/__tests__/data/career-prototypes.test.ts`, `src/__tests__/components/CareerPrototypes.test.tsx`,
  `src/__tests__/ro/ro-career-prototypes-gate.test.ts`.
