import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PAY_CHECKOUT_PATH,
  PAY_CONFIG_PATH,
  buildCheckoutBody,
  checkoutBodyHasPrice,
  createCheckoutOrderId,
  canShowPayCheckoutButton,
  fetchAdminSession,
  fetchPayEnabled,
  PAY_FETCH_TIMEOUT_MS,
  isAdminSessionPayload,
  isCheckoutOrderId,
  isMercadoPagoCheckoutUrl,
  isPayEnabledPayload,
  startPayCheckout,
} from "@/lib/pay-checkout";

const BASE = "https://contact.vientonorte.io";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("pay config fail-closed", () => {
  it("solo enabled === true enciende el botón", () => {
    expect(isPayEnabledPayload({ enabled: true })).toBe(true);
    expect(isPayEnabledPayload({ enabled: false })).toBe(false);
    expect(isPayEnabledPayload({ enabled: "true" })).toBe(false);
    expect(isPayEnabledPayload({ enabled: 1 })).toBe(false);
    expect(isPayEnabledPayload({})).toBe(false);
    expect(isPayEnabledPayload(null)).toBe(false);
  });

  it("GET /api/pay/config con enabled true", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ enabled: true }), { status: 200 }));
    await expect(fetchPayEnabled(fetchImpl as unknown as typeof fetch, BASE)).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(
      `${BASE}${PAY_CONFIG_PATH}`,
      expect.objectContaining({ method: "GET" })
    );
  });

  it.each([
    ["enabled false", new Response(JSON.stringify({ enabled: false }), { status: 200 })],
    ["cuerpo sin enabled", new Response(JSON.stringify({ ok: true }), { status: 200 })],
    ["HTTP 500", new Response("nope", { status: 500 })],
    ["HTTP 404", new Response("missing", { status: 404 })],
    ["JSON inválido", new Response("{", { status: 200 })],
  ])("queda apagado si %s", async (_label, response) => {
    const fetchImpl = vi.fn(async () => response);
    await expect(fetchPayEnabled(fetchImpl as unknown as typeof fetch, BASE)).resolves.toBe(false);
  });

  it("sesión admin solo con ok === true", async () => {
    expect(isAdminSessionPayload({ ok: true })).toBe(true);
    expect(isAdminSessionPayload({ ok: false })).toBe(false);
    expect(isAdminSessionPayload({})).toBe(false);
    const noSession = vi.fn(async () => new Response(JSON.stringify({ ok: false }), { status: 200 }));
    await expect(fetchAdminSession(noSession as unknown as typeof fetch, BASE)).resolves.toBe(false);
  });

  it("flag on sin admin no muestra el botón", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/pay/config")) {
        return new Response(JSON.stringify({ enabled: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: false }), { status: 200 });
    });
    await expect(canShowPayCheckoutButton(fetchImpl as unknown as typeof fetch, BASE)).resolves.toBe(false);
  });

  it("flag off con admin no muestra el botón", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/pay/config")) {
        return new Response(JSON.stringify({ enabled: false }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    await expect(canShowPayCheckoutButton(fetchImpl as unknown as typeof fetch, BASE)).resolves.toBe(false);
  });

  it("queda apagado si la red falla", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("network");
    });
    await expect(fetchPayEnabled(fetchImpl as unknown as typeof fetch, BASE)).resolves.toBe(false);
  });

  it("queda apagado si /api/pay/config supera el timeout", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        })
    );
    const pending = fetchPayEnabled(fetchImpl as unknown as typeof fetch, BASE);
    await vi.advanceTimersByTimeAsync(PAY_FETCH_TIMEOUT_MS);
    await expect(pending).resolves.toBe(false);
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.signal?.aborted).toBe(true);
  });
});

describe("pay checkout sin precio", () => {
  it("el cuerpo solo lleva orderId, sin precio", () => {
    const orderId = createCheckoutOrderId();
    expect(isCheckoutOrderId(orderId)).toBe(true);
    const body = buildCheckoutBody(orderId);
    expect(body).toEqual({ orderId });
    expect(checkoutBodyHasPrice(body)).toBe(false);
    expect(checkoutBodyHasPrice({ orderId, amount: 30000 })).toBe(true);
    expect(checkoutBodyHasPrice({ unit_price: 1 })).toBe(true);
  });

  it("POST /api/pay/checkout no envía monto ni concepto", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ init_point: "https://www.mercadopago.cl/checkout/v1/redirect?pref_id=abc" }), {
        status: 200,
      })
    );
    const result = await startPayCheckout(fetchImpl as unknown as typeof fetch, BASE);
    expect(result).toEqual({
      ok: true,
      initPoint: "https://www.mercadopago.cl/checkout/v1/redirect?pref_id=abc",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}${PAY_CHECKOUT_PATH}`);
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    const sent = JSON.parse(String(init.body));
    expect(Object.keys(sent)).toEqual(["orderId"]);
    expect(isCheckoutOrderId(sent.orderId)).toBe(true);
    expect(sent).not.toHaveProperty("amount");
    expect(sent).not.toHaveProperty("price");
    expect(sent).not.toHaveProperty("unit_price");
    expect(sent).not.toHaveProperty("currency");
    expect(sent).not.toHaveProperty("description");
  });

  it("rechaza init_point que no es https de Mercado Pago", async () => {
    expect(isMercadoPagoCheckoutUrl("https://www.mercadopago.cl/checkout")).toBe(true);
    expect(isMercadoPagoCheckoutUrl("http://www.mercadopago.cl/checkout")).toBe(false);
    expect(isMercadoPagoCheckoutUrl("https://evil.example/checkout")).toBe(false);
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ init_point: "https://evil.example/pay" }), { status: 200 })
    );
    await expect(startPayCheckout(fetchImpl as unknown as typeof fetch, BASE)).resolves.toEqual({ ok: false });
  });

  it("falla cerrado si checkout responde error", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: "payments_disabled" }), { status: 503 }));
    await expect(startPayCheckout(fetchImpl as unknown as typeof fetch, BASE)).resolves.toEqual({ ok: false });
  });
});
