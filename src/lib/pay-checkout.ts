/**
 * Cliente del botón de pago (tarjeta NJdzw0Dm).
 * GET /api/pay/config → {enabled}. Cualquier fallo, timeout (5 s) o enabled !== true = oculto.
 * El checkout del MVP es solo admin: el botón también exige sesión admin
 * (GET /api/admin/auth/session con ok=true). Sin sesión no se muestra, ni en test.
 * El checkout público queda para su propia tarjeta.
 * POST /api/pay/checkout: el precio lo fija el servidor; el cliente no envía monto.
 * Flujo de PR A: solo admin + Origin estricto; el cuerpo lleva orderId, nunca precio.
 */

export const PAY_API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_ADMIN_API_URL) ||
  "https://contact.vientonorte.io";

export const PAY_CONFIG_PATH = "/api/pay/config";
export const PAY_CHECKOUT_PATH = "/api/pay/checkout";
export const PAY_ADMIN_SESSION_PATH = "/api/admin/auth/session";

/** Copy definitivo: tarjeta 52Y9pYi0, con OK de Rö. */
export const PAY_COPY_PLACEHOLDER = "[COPY PENDIENTE 52Y9pYi0]";

/** Timeout de las lecturas de visibilidad. Si vence, el botón queda oculto. */
export const PAY_FETCH_TIMEOUT_MS = 5000;

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  input: string,
  init: RequestInit,
  timeoutMs: number = PAY_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error("timeout"), { name: "AbortError" }));
    }, timeoutMs);
  });
  const request = fetchImpl(input, { ...init, signal: controller.signal });
  // Si el timeout gana, el abort posterior no debe quedar como rechazo sin manejar.
  void request.catch(() => undefined);
  try {
    return await Promise.race([request, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

const PRICE_KEYS = [
  "amount",
  "price",
  "unit_price",
  "unitPrice",
  "currency",
  "currency_id",
  "description",
  "title",
  "items",
  "concept",
] as const;

const MP_HOSTS = new Set([
  "www.mercadopago.cl",
  "www.mercadopago.com",
  "www.mercadopago.com.ar",
  "sandbox.mercadopago.cl",
]);

const ORDER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function isPayEnabledPayload(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  return (data as { enabled?: unknown }).enabled === true;
}

export async function fetchPayEnabled(
  fetchImpl: typeof fetch = fetch,
  base: string = PAY_API_BASE
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(fetchImpl, `${base}${PAY_CONFIG_PATH}`, {
      method: "GET",
      credentials: "omit",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return false;
    const data: unknown = await res.json();
    return isPayEnabledPayload(data);
  } catch {
    return false;
  }
}

export function isAdminSessionPayload(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  return (data as { ok?: unknown }).ok === true;
}

/** Sesión admin del front. Fallo, 401 o ok !== true = sin sesión (fail-closed). */
export async function fetchAdminSession(
  fetchImpl: typeof fetch = fetch,
  base: string = PAY_API_BASE
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(fetchImpl, `${base}${PAY_ADMIN_SESSION_PATH}`, {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return false;
    const data: unknown = await res.json();
    return isAdminSessionPayload(data);
  } catch {
    return false;
  }
}

/** Visible solo con flag enabled y sesión admin. El público no ve el botón. */
export async function canShowPayCheckoutButton(
  fetchImpl: typeof fetch = fetch,
  base: string = PAY_API_BASE
): Promise<boolean> {
  const [enabled, admin] = await Promise.all([
    fetchPayEnabled(fetchImpl, base),
    fetchAdminSession(fetchImpl, base),
  ]);
  return enabled && admin;
}

export function checkoutBodyHasPrice(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  return PRICE_KEYS.some((key) => Object.prototype.hasOwnProperty.call(body, key));
}

export function createCheckoutOrderId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `wp${hex}`;
}

export function buildCheckoutBody(orderId: string = createCheckoutOrderId()): { orderId: string } {
  return { orderId };
}

export function isCheckoutOrderId(value: string): boolean {
  return ORDER_ID_RE.test(value);
}

export function isMercadoPagoCheckoutUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    return MP_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export type CheckoutResult =
  | { ok: true; initPoint: string }
  | { ok: false };

export async function startPayCheckout(
  fetchImpl: typeof fetch = fetch,
  base: string = PAY_API_BASE
): Promise<CheckoutResult> {
  const body = buildCheckoutBody();
  if (!isCheckoutOrderId(body.orderId) || checkoutBodyHasPrice(body)) return { ok: false };
  try {
    const res = await fetchImpl(`${base}${PAY_CHECKOUT_PATH}`, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false };
    const data: unknown = await res.json();
    if (!data || typeof data !== "object") return { ok: false };
    const initPoint =
      (data as { init_point?: unknown; initPoint?: unknown }).init_point ??
      (data as { initPoint?: unknown }).initPoint;
    if (typeof initPoint !== "string" || !isMercadoPagoCheckoutUrl(initPoint)) {
      return { ok: false };
    }
    return { ok: true, initPoint };
  } catch {
    return { ok: false };
  }
}
