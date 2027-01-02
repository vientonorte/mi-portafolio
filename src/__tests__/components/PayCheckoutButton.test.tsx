import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PayCheckoutButton } from "@/components/molecules/PayCheckoutButton";
import { PAY_COPY_PLACEHOLDER, PAY_FETCH_TIMEOUT_MS } from "@/lib/pay-checkout";
import { render as renderServicios } from "@/servicios/entry-server";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mockPayApis({
  enabled,
  admin,
  configStatus = 200,
}: {
  enabled: boolean;
  admin: boolean;
  configStatus?: number;
}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes("/api/pay/config")) {
      return new Response(JSON.stringify({ enabled }), {
        status: configStatus,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/api/admin/auth/session")) {
      return new Response(JSON.stringify(admin ? { ok: true, user: "vientonorte" } : { ok: false }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("unexpected", { status: 500 });
  });
}

describe("PayCheckoutButton estado oculto", () => {
  it("flag off => oculto aunque haya sesión admin", async () => {
    mockPayApis({ enabled: false, admin: true });
    const { container } = render(<PayCheckoutButton />);
    expect(container).toBeEmptyDOMElement();
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button", { name: PAY_COPY_PLACEHOLDER })).toBeNull();
  });

  it("flag on sin admin => oculto", async () => {
    mockPayApis({ enabled: true, admin: false });
    const { container } = render(<PayCheckoutButton />);
    expect(container).toBeEmptyDOMElement();
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button", { name: PAY_COPY_PLACEHOLDER })).toBeNull();
  });

  it("sigue oculto si la llamada falla", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const { container } = render(<PayCheckoutButton />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("sigue oculto si /api/pay/config supera el timeout", async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        })
    );
    const { container } = render(<PayCheckoutButton />);
    expect(container).toBeEmptyDOMElement();
    await vi.advanceTimersByTimeAsync(PAY_FETCH_TIMEOUT_MS);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button", { name: PAY_COPY_PLACEHOLDER })).toBeNull();
  });

  it("el prerender de /servicios/ no incluye el botón de pago", () => {
    const html = renderServicios();
    expect(html).not.toContain("data-pay-checkout");
    expect(html).not.toContain(PAY_COPY_PLACEHOLDER);
  });
});

describe("PayCheckoutButton visible solo con flag y sesión admin", () => {
  it("aparece con enabled=true y sesión admin, con rol botón, foco y teclado", async () => {
    const user = userEvent.setup();
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/api/pay/config")) {
        return new Response(JSON.stringify({ enabled: true }), { status: 200 });
      }
      if (url.includes("/api/admin/auth/session")) {
        return new Response(JSON.stringify({ ok: true, user: "vientonorte" }), { status: 200 });
      }
      if (url.includes("/api/pay/checkout")) {
        const body = JSON.parse(String(init?.body ?? "{}"));
        expect(Object.keys(body)).toEqual(["orderId"]);
        expect(body.amount).toBeUndefined();
        expect(body.price).toBeUndefined();
        return new Response(
          JSON.stringify({ init_point: "https://www.mercadopago.cl/checkout/v1/redirect?pref_id=test" }),
          { status: 200 }
        );
      }
      return new Response("unexpected", { status: 500 });
    });

    render(<PayCheckoutButton />);
    const button = await screen.findByRole("button", { name: PAY_COPY_PLACEHOLDER });
    expect(button).toHaveAttribute("type", "button");
    button.focus();
    expect(button).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://www.mercadopago.cl/checkout/v1/redirect?pref_id=test")
    );
  });
});
