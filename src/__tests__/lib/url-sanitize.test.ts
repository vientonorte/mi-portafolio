import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ALLOWED_QUERY_PARAMS,
  currentPageLocation,
  sanitizeAnalyticsUrlFields,
  sanitizePageLocation,
  resolvePagePath,
  safePageLocation,
  sanitizePagePath,
  sanitizeQuery,
  sanitizeReferrer,
} from "@/vn-core/analytics/url-sanitize";
import { pushDataLayer } from "@/vn-core/analytics/gtm";
import { trackPageView } from "@/vn-core/analytics/fo-events";
import { VNTracker } from "@/vn-core/analytics/tracker";
import { acceptConsent } from "@/lib/consent";

/**
 * Sprint 3 (MM-73) · Hackdr D2 · `page_location` / `page_path` salen sin PII en la query.
 * Allowlist exacta: utm_source|medium|campaign|term|content, gclid, gbraid, wbraid.
 */
const O = "https://vientonorte.io";

describe("allowlist", () => {
  it("es exactamente la acordada (TL + Hackdr D2)", () => {
    expect([...ALLOWED_QUERY_PARAMS]).toEqual([
      "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "gbraid", "wbraid",
    ]);
  });
});

describe("sanitizePageLocation", () => {
  it("?email=a@b.c&utm_source=x → solo utm_source=x", () => {
    const out = sanitizePageLocation(`${O}/servicios/?email=a@b.c&utm_source=x`);
    expect(out).toBe(`${O}/servicios/?utm_source=x`);
    expect(out).not.toContain("email");
    expect(out).not.toContain("a@b.c");
  });

  it("ruta hash: /#/servicios?email=a@b.c&utm_source=x → conserva la ruta y solo utm_source=x", () => {
    const out = sanitizePageLocation(`${O}/#/servicios?email=a@b.c&utm_source=x`);
    expect(out).toBe(`${O}/#/servicios?utm_source=x`);
    expect(out).not.toContain("email");
  });

  it("query real + query dentro de la ruta hash: ambas filtradas", () => {
    const out = sanitizePageLocation(`${O}/?utm_campaign=c&token=zz#/servicios?email=a@b.c&gclid=G1`);
    expect(out).toBe(`${O}/?utm_campaign=c#/servicios?gclid=G1`);
  });

  it("ruta hash sin query ni PII queda igual", () => {
    expect(sanitizePageLocation(`${O}/#/servicios`)).toBe(`${O}/#/servicios`);
  });

  it("fragmentos no-ruta se eliminan (#contacto, #token=secret)", () => {
    expect(sanitizePageLocation(`${O}/servicios/#contacto`)).toBe(`${O}/servicios/`);
    expect(sanitizePageLocation(`${O}/#token=secret`)).toBe(`${O}/`);
    expect(sanitizePageLocation(`${O}/?utm_source=x#access_token=abc&email=a@b.c`)).toBe(`${O}/?utm_source=x`);
  });

  it("fragmento anidado dentro de una ruta hash se elimina", () => {
    expect(sanitizePageLocation(`${O}/#/servicios#token=secret`)).toBe(`${O}/#/servicios`);
    expect(sanitizePageLocation(`${O}/#/servicios?utm_source=x#frag`)).toBe(`${O}/#/servicios?utm_source=x`);
  });

  it("sin query ni fragmento: sin cambios", () => {
    expect(sanitizePageLocation(`${O}/servicios/`)).toBe(`${O}/servicios/`);
    expect(sanitizePageLocation(`${O}/`)).toBe(`${O}/`);
  });

  it("todos los parámetros permitidos se conservan (atribución intacta)", () => {
    const q = "utm_source=google&utm_medium=cpc&utm_campaign=vn-q4&utm_term=ux+chile&utm_content=ad_1&gclid=Cj0KCQ-AbC_123&gbraid=0AAA-b&wbraid=CjkK_Z";
    expect(sanitizePageLocation(`${O}/?${q}`)).toBe(`${O}/?${q}`);
    expect(sanitizePageLocation(`${O}/#/x?${q}`)).toBe(`${O}/#/x?${q}`);
  });

  it("mezcla de permitidos y no permitidos conserva el orden y solo los permitidos", () => {
    expect(sanitizePageLocation(`${O}/?a=1&utm_medium=cpc&nombre=Ana&gclid=Z9&rut=1-9`)).toBe(
      `${O}/?utm_medium=cpc&gclid=Z9`,
    );
  });

  it("claves case-insensitive: se emiten en minúscula; el valor no se toca", () => {
    expect(sanitizePageLocation(`${O}/?UTM_Source=X&GCLID=AbC&Email=a@b.c`)).toBe(`${O}/?utm_source=X&gclid=AbC`);
  });

  it("clave codificada (utm%5Fsource) se normaliza; claves con prefijo parecido NO pasan", () => {
    expect(sanitizePageLocation(`${O}/?utm%5Fsource=x`)).toBe(`${O}/?utm_source=x`);
    expect(sanitizePageLocation(`${O}/?utm_source_x=1&xutm_source=1&utm_sourc=1&gclid2=1`)).toBe(`${O}/`);
  });

  it("parámetros permitidos sin valor se descartan; sin '?' vacío residual", () => {
    expect(sanitizePageLocation(`${O}/?utm_source=&utm_medium&email=a@b.c`)).toBe(`${O}/`);
  });

  it("credenciales y puerto: se descartan user:pass@, se conserva el origen", () => {
    expect(sanitizePageLocation("https://user:pass@vientonorte.io:8443/x?email=a@b.c")).toBe("https://vientonorte.io:8443/x");
  });

  it("fail-closed: relativa, malformada, esquema no http(s), no-string → '' sin lanzar", () => {
    for (const bad of ["/servicios?email=a@b.c", "servicios?email=a@b.c", "", "http://", "https://[::1", "javascript:alert(1)?email=a@b.c", "data:text/html,?email=a@b.c", undefined, null, 42, {}]) {
      let out: string | undefined;
      expect(() => {
        out = sanitizePageLocation(bad);
      }).not.toThrow();
      expect(out).toBe("");
    }
  });

  it("clave con % inválido no lanza y se descarta", () => {
    expect(sanitizePageLocation(`${O}/?%E0%A4%A=1&utm_source=x`)).toBe(`${O}/?utm_source=x`);
  });
});

describe("endurecimiento del valor (N1 · TL review)", () => {
  it("clave duplicada: solo el primer valor válido", () => {
    expect(sanitizePageLocation(`${O}/?utm_source=x&utm_source=email=a@b.c&utm_source=z`)).toBe(`${O}/?utm_source=x`);
  });
  it("valor con @ / %40 se descarta; el siguiente valor válido de la misma clave sí entra", () => {
    expect(sanitizePageLocation(`${O}/?utm_source=a@b.c&utm_medium=cpc`)).toBe(`${O}/?utm_medium=cpc`);
    expect(sanitizePageLocation(`${O}/?utm_source=a%40b.c`)).toBe(`${O}/`);
    expect(sanitizePageLocation(`${O}/?utm_source=a@b.c&utm_source=ok`)).toBe(`${O}/?utm_source=ok`);
  });
  it("valor de más de 256 caracteres se descarta", () => {
    expect(sanitizePageLocation(`${O}/?gclid=${"a".repeat(257)}`)).toBe(`${O}/`);
    expect(sanitizePageLocation(`${O}/?gclid=${"a".repeat(256)}`)).toBe(`${O}/?gclid=${"a".repeat(256)}`);
  });
});

describe("F4 (Hackdr) · caracteres de control en valores", () => {
  it("%0d%0a, %00, %7f y control crudos → el parámetro se descarta", () => {
    expect(sanitizePageLocation(`${O}/?utm_source=a%0d%0ab&utm_medium=cpc`)).toBe(`${O}/?utm_medium=cpc`);
    expect(sanitizePageLocation(`${O}/?utm_source=a%00b`)).toBe(`${O}/`);
    expect(sanitizePageLocation(`${O}/?utm_source=a%7Fb`)).toBe(`${O}/`);
    expect(sanitizePageLocation(`${O}/?utm_source=a%1Fb`)).toBe(`${O}/`);
  });
  it("PII dentro de un utm (correo, ';email=…') se descarta; valores normales con % válido pasan", () => {
    expect(sanitizePageLocation(`${O}/?utm_content=test@example.com`)).toBe(`${O}/`);
    expect(sanitizePageLocation(`${O}/?utm_source=a;email=test@example.com`)).toBe(`${O}/`);
    expect(sanitizePageLocation(`${O}/?utm_term=ux%20chile&utm_content=ad%2F1`)).toBe(`${O}/?utm_term=ux%20chile&utm_content=ad%2F1`);
  });
});

describe("F1 (Hackdr) · resolvePagePath en HashRouter: el fragmento que el router convierte en path no pasa", () => {
  const at = (url: string) => window.history.replaceState({}, "", url);
  afterEach(() => at("/"));

  it("/#frag=pii, /#access_token=abc123, /#reset/tok_ABC, /#contacto → pathname real", () => {
    for (const [url, routerPath] of [
      ["/?email=a@b.c&utm_source=x#frag=pii", "/frag=pii"],
      ["/#access_token=abc123", "/access_token=abc123"],
      ["/#reset/tok_ABC", "/reset/tok_ABC"],
      ["/#contacto", "/contacto"],
    ] as const) {
      at(url);
      const out = resolvePagePath(routerPath);
      expect(out).not.toMatch(/frag|access_token|tok_ABC|contacto|a@b\.c|email/);
      expect(out.startsWith("/")).toBe(true);
    }
    at("/?email=a@b.c&utm_source=x#frag=pii");
    expect(resolvePagePath("/frag=pii")).toBe("/?utm_source=x");
    at("/#access_token=abc123");
    expect(resolvePagePath("/access_token=abc123")).toBe("/");
  });

  it("ruta hash real (#/…) o sin hash: se usa la ruta del router, saneada", () => {
    at("/#/servicios?email=a@b.c&utm_source=x");
    expect(resolvePagePath("/servicios?email=a@b.c&utm_source=x")).toBe("/servicios?utm_source=x");
    at("/contacto/");
    expect(resolvePagePath("/contacto/")).toBe("/contacto/");
  });

  it("página con router de historial y ancla in-page: /servicios/#precios → /servicios/", () => {
    at("/servicios/?utm_medium=cpc&email=a@b.c#precios");
    expect(resolvePagePath("/servicios/#precios")).toBe("/servicios/?utm_medium=cpc");
  });
});

describe("page_referrer y fallback", () => {
  it("referrer interno con query: se sanea; externo: allowlist; vacío: ''", () => {
    expect(sanitizeReferrer(`${O}/servicios/?email=a@b.c&utm_source=x`)).toBe(`${O}/servicios/?utm_source=x`);
    expect(sanitizeReferrer("https://www.google.com/search?q=secreto")).toBe("https://www.google.com/search");
    expect(sanitizeReferrer("")).toBe("");
    expect(sanitizeReferrer("android-app://com.google.android.gm/")).toBe("android-app://com.google.android.gm");
    expect(sanitizeReferrer("nonsense")).toBe("");
  });
  it("safePageLocation nunca devuelve vacío y no filtra la query", () => {
    window.history.replaceState({}, "", "/x/?email=a@b.c&utm_source=x");
    expect(safePageLocation()).toBe(`${window.location.origin}/x/?utm_source=x`);
    window.history.replaceState({}, "", "/");
  });
});

describe("sanitizePagePath", () => {
  it("N3 · con esquema no-http(s) → ''", () => {
    expect(sanitizePagePath("javascript:alert(1)")).toBe("");
    expect(sanitizePagePath("data:text/html,x")).toBe("");
  });

  it("/servicios?email=a@b.c&utm_source=x → /servicios?utm_source=x", () => {
    expect(sanitizePagePath("/servicios?email=a@b.c&utm_source=x")).toBe("/servicios?utm_source=x");
  });

  it("ruta hash: /#/servicios?email=a@b.c&utm_source=x y #/servicios?… → ruta + solo utm_source=x", () => {
    expect(sanitizePagePath("/#/servicios?email=a@b.c&utm_source=x")).toBe("/#/servicios?utm_source=x");
    expect(sanitizePagePath("#/servicios?email=a@b.c&utm_source=x")).toBe("/#/servicios?utm_source=x");
  });

  it("fragmentos no-ruta eliminados: /servicios#contacto, /x#token=secret", () => {
    expect(sanitizePagePath("/servicios#contacto")).toBe("/servicios");
    expect(sanitizePagePath("/x#token=secret")).toBe("/x");
    expect(sanitizePagePath("/x?utm_source=a#token=secret")).toBe("/x?utm_source=a");
  });

  it("sin query: sin cambios; todos los permitidos: se conservan", () => {
    expect(sanitizePagePath("/servicios/")).toBe("/servicios/");
    const q = "utm_source=a&utm_medium=b&utm_campaign=c&utm_term=d&utm_content=e&gclid=f&gbraid=g&wbraid=h";
    expect(sanitizePagePath(`/x?${q}`)).toBe(`/x?${q}`);
  });

  it("//host/x no cuela un host en page_path", () => {
    expect(sanitizePagePath("//evil.example/x?email=a@b.c")).toBe("/x");
  });

  it("fail-closed: malformada o no-string → '' sin lanzar", () => {
    for (const bad of ["", "http://[::1", undefined, null, 7]) {
      let out: string | undefined;
      expect(() => {
        out = sanitizePagePath(bad);
      }).not.toThrow();
      expect(out).toBe("");
    }
  });
});

describe("sanitizeQuery / sanitizeAnalyticsUrlFields", () => {
  it("acepta con o sin '?'", () => {
    expect(sanitizeQuery("?email=a&utm_source=x")).toBe("?utm_source=x");
    expect(sanitizeQuery("email=a&utm_source=x")).toBe("?utm_source=x");
    expect(sanitizeQuery("")).toBe("");
  });

  it("idempotente y elimina campos no saneables", () => {
    const once = sanitizeAnalyticsUrlFields({
      event: "page_view",
      page_location: `${O}/?email=a@b.c&utm_source=x`,
      page_path: "/a?email=a@b.c",
    });
    expect(once).toEqual({ event: "page_view", page_location: `${O}/?utm_source=x`, page_path: "/a" });
    expect(sanitizeAnalyticsUrlFields(once)).toEqual(once);
    const bad = sanitizeAnalyticsUrlFields({ event: "page_view", page_location: "/rel?email=a@b.c", page_path: 5 });
    expect(bad).toEqual({ event: "page_view" });
  });

  it("N2 · también page_referrer y claves con otra capitalización", () => {
    const out = sanitizeAnalyticsUrlFields({
      Page_Location: `${O}/?email=a@b.c&utm_source=x`,
      page_referrer: `${O}/a?token=1`,
    });
    expect(out).toEqual({ page_location: `${O}/?utm_source=x`, page_referrer: `${O}/a` });
  });
});

/* ------------------------------------------------------------------ integración (call sites) */

const KEY = "vn-consent-v1";
type DL = { dataLayer?: unknown[] };
const dl = () => ((window as unknown as DL).dataLayer ?? []) as Record<string, unknown>[];
const pageViews = () => dl().filter((x) => x.event === "page_view");
let gtagCalls: unknown[][] = [];

function visit(url: string) {
  window.history.replaceState({}, "", url);
}

beforeEach(() => {
  localStorage.clear();
  (window as unknown as DL).dataLayer = [];
  gtagCalls = [];
  (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag = vi.fn((...a: unknown[]) => {
    gtagCalls.push(a);
  });
});
afterEach(() => {
  localStorage.clear();
  visit("/");
});

const grant = () =>
  localStorage.setItem(KEY, JSON.stringify({ analytics: true, ads: true, ts: 1, version: 1 }));

describe("call sites (jsdom): page_location y page_path salen saneados", () => {
  it("currentPageLocation lee la URL real y la sanea (query + ruta hash)", () => {
    visit("/?utm_source=x&email=a@b.c#/servicios?email=a@b.c&gclid=G");
    expect(currentPageLocation()).toBe(`${window.location.origin}/?utm_source=x#/servicios?gclid=G`);
  });

  it("VNTracker.page → dataLayer y gtag sin PII; utm_source se conserva", () => {
    grant();
    visit("/?email=a@b.c&utm_source=x#/servicios?email=a@b.c");
    new VNTracker({ project: "mi-portafolio", enabled: true }).page("/servicios?email=a@b.c&utm_source=x#contacto", "T");
    const pv = pageViews()[0];
    expect(pv.page_location).toBe(`${window.location.origin}/?utm_source=x#/servicios`);
    expect(pv.page_path).toBe("/servicios?utm_source=x");
    const g = gtagCalls.find((c) => c[0] === "event" && c[1] === "page_view")![2] as Record<string, string>;
    expect(g.page_location).toBe(pv.page_location);
    expect(g.page_path).toBe(pv.page_path);
    expect(JSON.stringify([pageViews(), gtagCalls])).not.toContain("a@b.c");
  });

  it("trackPageView → page_location explícita saneada (sin default gtag de URL completa)", () => {
    grant();
    visit("/?email=a@b.c&utm_source=x#/servicios?email=a@b.c&utm_medium=cpc");
    trackPageView("/servicios?email=a@b.c#token=secret", "T");
    const pv = pageViews()[0];
    expect(pv.page_path).toBe("/servicios");
    expect(pv.page_location).toBe(`${window.location.origin}/?utm_source=x#/servicios?utm_medium=cpc`);
    const g = gtagCalls.find((c) => c[0] === "event" && c[1] === "page_view")![2] as Record<string, string>;
    expect(g.page_location).toBe(pv.page_location);
    expect(JSON.stringify([pageViews(), gtagCalls])).not.toMatch(/a@b\.c|secret/);
  });

  it("page_view diferido (flush al aceptar): sale saneado, una sola vez", () => {
    visit("/?email=a@b.c&utm_source=x");
    trackPageView("/servicios?email=a@b.c", "T"); // sin consentimiento → pendiente
    expect(pageViews()).toHaveLength(0);
    acceptConsent();
    const pvs = pageViews();
    expect(pvs).toHaveLength(1);
    expect(pvs[0].page_path).toBe("/servicios");
    expect(pvs[0].page_location).toBe(`${window.location.origin}/?utm_source=x`);
    expect(JSON.stringify(dl())).not.toContain("a@b.c");
  });

  it("pushDataLayer saneará aunque el llamador pase una URL cruda", () => {
    grant();
    pushDataLayer({ event: "page_view", page_location: `${O}/?email=a@b.c&utm_source=x`, page_path: "/p?email=a@b.c" });
    expect(pageViews()[0]).toMatchObject({ page_location: `${O}/?utm_source=x`, page_path: "/p" });
  });
});
