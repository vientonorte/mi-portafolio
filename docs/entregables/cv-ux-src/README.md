# Fuente del CV UX y Producto (ES y EN)

- `content.py`: contenido ES y EN. Solo reescribe lo que ya estaba en el CV publicado y en la SSOT `TRAYECTORIA-INVESTIGACION-RO`. No agregar datos que no estén en la SSOT.
- `build.py` + `helpers.py`: generan los `.docx` (diseño y ATS) con python-docx.
- `run.sh`: genera los `.docx` y los PDF etiquetados con LibreOffice (ES = es-CL, EN = en-US).
- `CV_UX_Product_ES.docx` / `CV_UX_Product_EN.docx`: fuentes de `public/cv-rodrigo-gaete-ux.pdf` y `public/cv-rodrigo-gaete-ux-en.pdf`.
- Las variantes ATS (`public/Rodrigo-Gaete-CV-{ES,EN}-ATS.docx`) tienen el mismo contenido, una sola columna, sin tablas ni imágenes, y el cargo antes de la organización.
