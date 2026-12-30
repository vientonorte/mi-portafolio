/**
 * Comparación en tiempo constante. Recorre siempre el máximo de ambos largos
 * para no filtrar la longitud, y exige igualdad de tamaño al final.
 */
export function timingSafeStringEqual(a, b) {
  const bufA = new TextEncoder().encode(String(a ?? ''));
  const bufB = new TextEncoder().encode(String(b ?? ''));
  const maxLength = Math.max(bufA.length, bufB.length, 1);
  let diff = bufA.length === bufB.length ? 0 : 1;
  for (let i = 0; i < maxLength; i += 1) {
    const byteA = i < bufA.length ? bufA[i] : 0;
    const byteB = i < bufB.length ? bufB[i] : 0;
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}
