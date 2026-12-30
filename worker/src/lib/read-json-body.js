/**
 * Lectura acotada del body JSON de escrituras públicas.
 *
 * Tope: MAX_PUBLIC_BODY_BYTES (16 KiB). Cubre formularios (mensaje ≤ 4000)
 * y lotes de demo/heat (hasta 40 eventos).
 *
 * 1. Si Content-Length declara un tamaño mayor, 413 sin leer.
 * 2. Siempre se mide el tamaño real por flujo, también si falta Content-Length
 *    o si el valor declarado es menor que los bytes recibidos.
 */

export const MAX_PUBLIC_BODY_BYTES = 16 * 1024;

/**
 * @returns {Promise<
 *   | { ok: true, body: unknown }
 *   | { ok: false, status: 400 | 413, error: string }
 * >}
 */
export async function readJsonBody(request, maxBytes = MAX_PUBLIC_BODY_BYTES) {
  const declaredHeader = request.headers.get('Content-Length');
  if (declaredHeader != null && declaredHeader !== '') {
    const declared = Number(declaredHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: 'Cuerpo demasiado grande' };
    }
  }

  const bytes = await readBodyBytes(request, maxBytes);
  if (bytes === null) {
    return { ok: false, status: 413, error: 'Cuerpo demasiado grande' };
  }

  try {
    const text = new TextDecoder().decode(bytes);
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: 'JSON inválido' };
  }
}

/** @returns {Promise<Uint8Array | null>} null si el flujo supera maxBytes. */
async function readBodyBytes(request, maxBytes) {
  if (!request.body) {
    const buf = new Uint8Array(await request.arrayBuffer());
    return buf.byteLength > maxBytes ? null : buf;
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      total += chunk.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* el flujo ya se corta al superar el tope */
        }
        return null;
      }
      chunks.push(chunk);
    }
  } catch {
    return new Uint8Array();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
