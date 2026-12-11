/**
 * A6 · Quita CR/LF y demás caracteres de control (incl. NEL y separadores de
 * línea/párrafo Unicode) de un valor de texto corto. Evita inyección de líneas
 * en asuntos/cabeceras de correo y líneas falsas en el cuerpo del aviso.
 * Cada tramo de caracteres de control se reemplaza por un espacio.
 */
export function stripControl(value) {
  return String(value)
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .trim();
}
