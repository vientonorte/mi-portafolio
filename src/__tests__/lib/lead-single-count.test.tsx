/**
 * Un envío de /servicios/ con HTTP 200 deja EXACTAMENTE:
 *   - 1 `generate_lead` en el dataLayer del navegador (la conversión de Ads), y
 *   - 1 `lead_server` en la llamada de Measurement Protocol del worker (respaldo; no es conversión),
 * y 0 `generate_lead` del servidor. Aquí el formulario real habla con el `handleContact` real del worker
 * (fetch puenteado, KV en memoria, sin red): se cuentan los dos lados del mismo envío (PO/TL, #420).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { ServiciosContactForm } from "@/servicios/ServiciosContactForm";
import type { ServiciosIntentValue } from "@/servicios/servicios-content";
// @ts-expect-error módulo JS del worker, sin tipos
import { handleContact } from "../../../worker/src/contact.js";
import { CONSENT_STORAGE_KEY, acceptConsent, rejectConsent } from "@/lib/consent";

type DL = Array<Record<string, unknown>>;
const dl = () => ((window as unknown as { dataLayer?: DL }).dataLayer ?? []);
const browserLeads = () => dl().filter((e) => e && e.event === "generate_lead");

const MP_URL = "https://www.google-analytics.com/mp/collect";
const CORS = { "Access-Control-Allow-Origin": "*" };

function makeKv() {
  const store = new Map<string, string>();
  return {
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    put: vi.fn(async (k: string, v: string) => {
      store.set(k, v);
    }),
  };
}

function Harness() {
  const [intent, setIntent] = useState<ServiciosIntentValue>("");
  return <ServiciosContactForm intent={intent} onIntentChange={setIntent} />;
}

let mpEvents: Array<{ name: string; params: Record<string, unknown> }>;
let workerStatuses: number[];

beforeEach(() => {
  (window as unknown as { dataLayer: DL }).dataLayer = [];
  sessionStorage.clear();
  mpEvents = [];
  workerStatuses = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(MP_URL)) {
      mpEvents.push(...JSON.parse(String(init?.body)).events);
      return new Response(null, { status: 204 });
    }
    if (/\/api\/contact/.test(url)) {
      const env = { ADMIN_KV: makeKv(), GA4_MP_API_SECRET: "test-only" };
      const res: Response = await handleContact(new Request(url, init), env, CORS);
      workerStatuses.push(res.status);
      return res;
    }
    return new Response(JSON.stringify({ success: "true" }), { status: 200 });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

let sentBodies: Array<Record<string, unknown>>;

async function submitOnce() {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: "Ana Prueba" } });
  fireEvent.change(screen.getByLabelText(/^Correo/), { target: { value: "ana@pyme.cl" } });
  fireEvent.click(screen.getByLabelText("Web nueva"));
  fireEvent.change(screen.getByLabelText(/^Cuéntanos más/), {
    target: { value: "Necesito una web para mi local, +56 987654321" },
  });
  fireEvent.click(screen.getByLabelText(/Acepto que Viento Norte/));
  // el antibot del worker exige un tiempo mínimo de llenado
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
  await waitFor(() => expect(workerStatuses).toEqual([200]));
  await new Promise((r) => setTimeout(r, 50));
}

describe("un envío con 200 según el aviso de cookies (PO 9-dic, consent_analytics)", () => {
  beforeEach(() => {
    sentBodies = [];
    const original = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const impl = original.getMockImplementation?.();
    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (/\/api\/contact/.test(url)) sentBodies.push(JSON.parse(String(init?.body)));
      return impl!(input, init);
    });
  });

  it("aceptó: 1 generate_lead del navegador + 1 lead_server del worker, sin PII", async () => {
    acceptConsent();
    await submitOnce();
    expect(sentBodies[0].consent_analytics).toBe(true);
    expect(browserLeads()).toHaveLength(1);
    expect(mpEvents.map((e) => e.name)).toEqual(["lead_server"]);
    expect(mpEvents.filter((e) => e.name === "generate_lead")).toHaveLength(0);
    expect(JSON.stringify(mpEvents)).not.toMatch(/Ana Prueba|ana@pyme\.cl|987654321|Necesito una web|@/);
  });

  it("rechazó: 0 generate_lead y 0 eventos MP (el lead igual se guarda y responde 200)", async () => {
    rejectConsent();
    await submitOnce();
    expect(sentBodies[0].consent_analytics).toBe(false);
    expect(browserLeads()).toHaveLength(0);
    expect(mpEvents).toHaveLength(0);
  });

  it("sin elección (aviso abierto): 0 generate_lead y 0 eventos MP", async () => {
    localStorage.removeItem(CONSENT_STORAGE_KEY);
    await submitOnce();
    expect(sentBodies[0].consent_analytics).toBe(false);
    expect(browserLeads()).toHaveLength(0);
    expect(mpEvents).toHaveLength(0);
  });
});
