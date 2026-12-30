/**
 * IP de cliente para límites de envío.
 *
 * En producción Cloudflare escribe CF-Connecting-IP. X-Forwarded-For lo puede
 * mandar el cliente: no se usa nunca para elegir cupo.
 *
 * Sin CF-Connecting-IP (o con un valor que no es IPv4/IPv6) todas esas
 * peticiones comparten el cubo `missing`. Cambiar X-Forwarded-For no abre
 * un cupo nuevo.
 *
 * IPv6 se agrupa por prefijo /64: un mismo enlace no multiplica cupos
 * rotando direcciones dentro de su red.
 */

export const MISSING_CLIENT_IP = 'missing';

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function parseIpv4(value) {
  const match = IPV4_RE.exec(value);
  if (!match) return null;
  const parts = match.slice(1).map((part) => Number(part));
  if (parts.some((n) => n > 255)) return null;
  return parts.join('.');
}

function parseHextet(part) {
  if (!part || part.length > 4 || !/^[0-9a-f]+$/i.test(part)) return null;
  return Number.parseInt(part, 16);
}

/**
 * Expande una IPv6 a 8 hextets. Acepta forma comprimida y IPv4 embebida al final.
 * @returns {number[] | null}
 */
export function expandIpv6(value) {
  let input = String(value || '').trim().toLowerCase();
  if (!input) return null;
  if (input.startsWith('[') && input.endsWith(']')) input = input.slice(1, -1);
  if (input.includes('%')) input = input.slice(0, input.indexOf('%'));
  if (!input.includes(':')) return null;

  const halves = input.split('::');
  if (halves.length > 2) return null;

  const parseSide = (side) => {
    if (!side) return [];
    const raw = side.split(':');
    const out = [];
    for (let i = 0; i < raw.length; i += 1) {
      const piece = raw[i];
      if (piece.includes('.')) {
        if (i !== raw.length - 1) return null;
        const v4 = parseIpv4(piece);
        if (!v4) return null;
        const nums = v4.split('.').map(Number);
        out.push((nums[0] << 8) | nums[1], (nums[2] << 8) | nums[3]);
        continue;
      }
      const hextet = parseHextet(piece);
      if (hextet === null) return null;
      out.push(hextet);
    }
    return out;
  };

  const head = parseSide(halves[0]);
  const tail = halves.length === 2 ? parseSide(halves[1]) : [];
  if (!head || !tail) return null;

  if (halves.length === 1) {
    return head.length === 8 ? head : null;
  }
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...Array(missing).fill(0), ...tail];
}

function formatHextet(n) {
  return n.toString(16);
}

/** Identidad de cupo: IPv4 tal cual, IPv6 como prefijo /64, resto → missing. */
export function rateLimitIdentity(ip) {
  const raw = String(ip || '').trim();
  if (!raw || raw === MISSING_CLIENT_IP) return MISSING_CLIENT_IP;

  const mapped = raw.toLowerCase().match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) {
    const v4 = parseIpv4(mapped[1]);
    return v4 || MISSING_CLIENT_IP;
  }

  const v4 = parseIpv4(raw);
  if (v4) return v4;

  const hextets = expandIpv6(raw);
  if (!hextets) return MISSING_CLIENT_IP;
  return `${formatHextet(hextets[0])}:${formatHextet(hextets[1])}:${formatHextet(hextets[2])}:${formatHextet(hextets[3])}::/64`;
}

/**
 * IP de confianza para límites de envío, demo/heat y arranque admin.
 * Nunca lee X-Forwarded-For.
 */
export function trustedClientIp(request) {
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf && cf.trim()) return cf.trim();
  return MISSING_CLIENT_IP;
}

/**
 * IP usada solo por el límite de pagos (fuera de esta tarjeta).
 * Conserva el comportamiento previo: CF-Connecting-IP, si no el primer
 * X-Forwarded-For, si no `unknown`.
 */
export function payClientIp(request) {
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf) return cf.trim();
  const xff = request.headers.get('X-Forwarded-For');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}
