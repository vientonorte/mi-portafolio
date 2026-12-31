/**
 * /servicios/ (ES/EN) · detalles «lazy» (TL 9-dic; decisión de Rö: ninguna viñeta vacía al copiar).
 * El contenido de cada <details> («Ver el detalle» en las tarjetas de servicio y «Ver detalle» en
 * Experiencias) se monta solo cuando está abierto. El <summary> nativo no cambia.
 */
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { render as renderServicios } from "@/servicios/entry-server";
import type { StaticLocale as ServiciosLocale } from "@/lib/static-locale";
import { ServiciosPage } from "@/servicios/ServiciosPage";

afterEach(cleanup);

const DETAIL_SEL = "details[data-detail], details[data-case-detail]";

function liInDetails(root: ParentNode) {
  return [...root.querySelectorAll(DETAIL_SEL)].reduce((n, d) => n + d.querySelectorAll("li").length, 0);
}

describe("Detalles lazy en /servicios/", () => {
  for (const locale of ["es", "en"] as ServiciosLocale[]) {
    it(`prerender ${locale.toUpperCase()}: 0 li dentro de details y 0 li vacíos`, () => {
      const doc = new DOMParser().parseFromString(`<body>${renderServicios({ locale })}</body>`, "text/html");
      expect(doc.querySelectorAll(DETAIL_SEL).length).toBeGreaterThan(0);
      expect(liInDetails(doc)).toBe(0);
      const empty = [...doc.querySelectorAll("li")].filter((li) => !(li.textContent ?? "").trim());
      expect(empty).toHaveLength(0);
      // Las etiquetas rubro/servicio siguen con texto.
      for (const tag of doc.querySelectorAll('[data-tag="rubro"], [data-tag="servicio"]'))
        expect(tag.textContent?.trim()).toBeTruthy();
    });

    it(`cliente ${locale.toUpperCase()}: abrir monta los li con texto y cerrar los desmonta`, async () => {
      const { container } = render(<ServiciosPage locale={locale} />);
      const details = [...container.querySelectorAll<HTMLDetailsElement>(DETAIL_SEL)];
      expect(details.length).toBeGreaterThan(0);
      for (const d of details) {
        const summary = d.querySelector("summary")!;
        expect(d.open).toBe(false);
        expect(d.querySelectorAll("li")).toHaveLength(0);
        fireEvent.click(summary);
        await waitFor(() => expect(d.querySelectorAll("li").length).toBeGreaterThan(0));
        expect(d.open).toBe(true);
        for (const li of d.querySelectorAll("li")) expect(li.textContent?.trim()).toBeTruthy();
        fireEvent.click(summary);
        await waitFor(() => expect(d.querySelectorAll("li")).toHaveLength(0));
        expect(d.open).toBe(false);
      }
    });
  }
});

describe("Detalles lazy: apertura por hash", () => {
  afterEach(() => {
    window.history.replaceState(null, "", window.location.pathname);
  });
  for (const locale of ["es", "en"] as ServiciosLocale[]) {
    it("abre el detalle consultoria-ux desde el hash en " + locale, async () => {
      window.history.replaceState(null, "", window.location.pathname + "#consultoria-ux");
      const { container } = render(<ServiciosPage locale={locale} />);
      const d = container.querySelector<HTMLDetailsElement>("#consultoria-ux details[data-detail]")!;
      expect(d).not.toBeNull();
      await waitFor(() => {
        expect(d.open).toBe(true);
        expect(d.querySelectorAll("li").length).toBeGreaterThan(0);
      });
      expect(d.querySelector("summary")?.textContent?.trim()).toBeTruthy();
      window.history.replaceState(null, "", window.location.pathname + "#web-pymes");
      fireEvent(window, new Event("hashchange"));
      await waitFor(() => {
        expect(d.open).toBe(false);
        expect(d.querySelectorAll("li")).toHaveLength(0);
      });
    });
  }
});
