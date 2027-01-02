import { describe, it, expect } from "vitest";
import { render } from "@/servicios/entry-server";

describe("Página de Servicios", () => {
  it("debería no mostrar elementos específicos en español", async () => {
    const html = await render({ locale: "es" });
    const doc = new DOMParser().parseFromString("<body>" + html + "</body>", "text/html");

    expect(doc.querySelector('[data-concept="claro"]')).toBeNull();
    expect(doc.querySelector('[data-concept="walmart"]')).toBeNull();
    expect(doc.querySelector('[data-concept="transvip"]')).toBeNull();

    expect(html).not.toMatch(/\b(Claro|Walmart|Transvip)\b/i);
    expect(html).not.toMatch(/images\/cases\/claro/);
    expect(html).not.toMatch(/images\/cases\/walmart/);
    expect(html).not.toMatch(/images\/cases\/transvip/);

    expect(doc.querySelector('#experiencias')).not.toBeNull();
    expect(doc.querySelector('#experiencias [data-vn-case="mobiliario-edu"]')).not.toBeNull();
  });

  it("debería no mostrar elementos específicos en inglés", async () => {
    const html = await render({ locale: "en" });
    const doc = new DOMParser().parseFromString("<body>" + html + "</body>", "text/html");

    expect(doc.querySelector('[data-concept="claro"]')).toBeNull();
    expect(doc.querySelector('[data-concept="walmart"]')).toBeNull();
    expect(doc.querySelector('[data-concept="transvip"]')).toBeNull();

    expect(html).not.toMatch(/\b(Claro|Walmart|Transvip)\b/i);
    expect(html).not.toMatch(/images\/cases\/claro/);
    expect(html).not.toMatch(/images\/cases\/walmart/);
    expect(html).not.toMatch(/images\/cases\/transvip/);

    // La versión inglesa solo contiene la oferta y el contacto; las experiencias son exclusivas de ES.
    expect(doc.querySelector('main[data-page="servicios"][data-locale="en"]')).not.toBeNull();
    expect(doc.querySelector('#contacto')).not.toBeNull();
  });
});
