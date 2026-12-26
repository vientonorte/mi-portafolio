# Fuente del CV UX y Producto (ES y EN)

- `content.py`: contenido ES y EN.
- **Fuentes admitidas para los datos del CV:** la SSOT `TRAYECTORIA-INVESTIGACION-RO`, el perfil de LinkedIn de Rö (https://www.linkedin.com/in/rodrigo-gaete-ux, aceptado por Rö el 9-dic-2026 como fuente válida) y el portafolio https://ro.vientonorte.io (datos en `src/data/*.ts` y `src/components/organisms/Experience.tsx` de este repo). Cada afirmación nueva debe tener su fuente en la tabla «Fuentes» del PR. Las cifras y fechas solo entran con fuente en la SSOT o en el portafolio. Lo que no tiene fuente queda fuera y se marca NO DATO.
- `build.py` + `helpers.py`: generan los `.docx` (diseño y ATS) con python-docx. Fijan las fechas de metadatos del DOCX en 2026-12-09.
- `run.sh`: genera los `.docx` y los PDF etiquetados con LibreOffice (ES = es-CL, EN = en-US).
- `CV_UX_Product_ES.docx` / `CV_UX_Product_EN.docx`: fuentes de `public/cv-rodrigo-gaete-ux.pdf` y `public/cv-rodrigo-gaete-ux-en.pdf`.
- Las variantes ATS (`public/Rodrigo-Gaete-CV-{ES,EN}-ATS.docx`) tienen el mismo contenido, una sola columna, sin tablas ni imágenes, y el cargo antes de la organización.
- **micro1 (Rö 2026-12-09 15:29 CL: «No, sigo en micro1»):** vigente. En el CV: «jul 2026 – actualidad» (EN «Jul 2026 – Present»), viñetas en presente y en la cabecera «Actualmente»/«Currently» junto a Viento Norte. Coincide con el portafolio («Actualidad»).
