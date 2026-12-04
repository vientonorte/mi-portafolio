/**
 * generate_lead del navegador en /servicios/ (medición de conversiones Ads, TL 4-dic).
 * Cubre el código que YA está en main (form-lead.ts + ServiciosContactForm): un envío con HTTP 200
 * deja exactamente 1 generate_lead en el dataLayer; 4xx, 5xx, ok:false, red y timeout dejan 0;
 * doble click o doble submit dejan 1. Sin PII. fetch mockeado: no sale ninguna petición real.
 * (El worker ya no repite el nombre: manda `lead_server`, ver worker/src/__tests__/contact-lead-server.test.js.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { ServiciosContactForm } from "@/servicios/ServiciosContactForm";
import type { ServiciosIntentValue } from "@/servicios/servicios-content";

type DL = Array<Record<string, unknown>>;
const dl = () => ((window as unknown as { dataLayer?: DL }).dataLayer ?? []);
const leads = () => dl().filter((e) => e && e.event === "generate_lead");

/** Payload real de main (form-lead.ts): sin PII; topic = opción cerrada del formulario. */
const EXPECTED = {
  event: "generate_lead",
  category: "conversion",
  lead_type: "contact_form",
  form_id: "servicios",
  topic: "Web nueva",
};
const PII = /Ana Prueba|ana@pyme\.cl|\+56|987654321|Necesito una web|@/;

function Harness({ source }: { source?: string }) {
  const [intent, setIntent] = useState<ServiciosIntentValue>("");
  return <ServiciosContactForm intent={intent} onIntentChange={setIntent} source={source} />;
}

function fillAndGetForm(source?: string) {
  const { container } = render(<Harness source={source} />);
  fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: "Ana Prueba" } });
  fireEvent.change(screen.getByLabelText(/^Correo/), { target: { value: "ana@pyme.cl" } });
  fireEvent.click(screen.getByLabelText("Web nueva"));
  fireEvent.change(screen.getByLabelText(/^Cuéntanos más/), {
    target: { value: "Necesito una web para mi local, +56 987654321" },
  });
  fireEvent.click(screen.getByLabelText(/Acepto que Viento Norte/));
  return container.querySelector("form") as HTMLFormElement;
}

const settle = () => new Promise((r) => setTimeout(r, 30));

beforeEach(() => {
  (window as unknown as { dataLayer: DL }).dataLayer = [];
  sessionStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("generate_lead · /servicios/ · solo tras HTTP 200 del worker", () => {
  it("HTTP 200 → exactamente 1 generate_lead, con el payload de main y sin PII", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    fillAndGetForm();
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(leads()).toHaveLength(1));
    await settle();
    expect(leads()).toHaveLength(1);
    expect(leads()[0]).toEqual(EXPECTED);
    expect(JSON.stringify(leads())).not.toMatch(PII);
    for (const k of ["name", "nombre", "email", "correo", "message", "detalle", "phone", "telefono"]) {
      expect(leads()[0]).not.toHaveProperty(k);
    }
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("no hace push en el click: mientras el worker no responde hay 0 push", async () => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise<Response>(() => {}));
    fillAndGetForm();
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(1));
    await settle();
    expect(leads()).toHaveLength(0);
  });

  it.each([400, 422, 429, 500, 503])("HTTP %i → 0 push", async (status) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: false, error: "x" }), { status }));
    fillAndGetForm();
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No pudimos enviar/));
    expect(leads()).toHaveLength(0);
  });

  it("2xx con { ok: false } del worker → 0 push", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: false }), { status: 200 }));
    fillAndGetForm();
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No pudimos enviar/));
    expect(leads()).toHaveLength(0);
  });

  it("error de red → 0 push", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    fillAndGetForm();
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No pudimos enviar/));
    expect(leads()).toHaveLength(0);
  });

  it("timeout (AbortError / TimeoutError) → 0 push", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new DOMException("The operation timed out", "TimeoutError"));
    fillAndGetForm();
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No pudimos enviar/));
    expect(leads()).toHaveLength(0);
  });

  it("validación fallida (sin llegar al worker) → 0 push y 0 fetch", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await settle();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(leads()).toHaveLength(0);
  });
});

describe("generate_lead · /servicios/ · una sola vez por envío", () => {
  it("doble click en Enviar → 1 fetch y 1 push", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    fillAndGetForm();
    const btn = screen.getByRole("button", { name: "Enviar mensaje" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(leads()).toHaveLength(1));
    await settle();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(leads()).toHaveLength(1);
  });

  it("doble submit directo (Enter repetido, sin pasar por el botón) → 1 fetch y 1 push", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const form = fillAndGetForm();
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(leads()).toHaveLength(1));
    await settle();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(leads()).toHaveLength(1);
  });

  it("reintento tras un error: el error no cuenta y el reintento exitoso cuenta una vez", async () => {
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false }), { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const form = fillAndGetForm();
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No pudimos enviar/));
    expect(leads()).toHaveLength(0);
    fireEvent.submit(form);
    await waitFor(() => expect(leads()).toHaveLength(1));
    await settle();
    expect(f).toHaveBeenCalledTimes(2);
    expect(leads()).toHaveLength(1);
    expect(leads()[0]).toEqual(EXPECTED);
  });
});

describe("generate_lead · rubros (mismo componente, otro source)", () => {
  it("source web-<rubro> manda su propio form_id", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    fillAndGetForm("web-dental");
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(leads()).toHaveLength(1));
    expect(leads()[0]).toMatchObject({ form_id: "web-dental" });
  });
});
