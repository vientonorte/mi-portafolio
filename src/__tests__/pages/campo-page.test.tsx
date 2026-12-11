/**
 * /campo/ — landing de Campo (SEO/SEM). Ruta estática prerenderizada (mismo patrón que /privacidad/):
 * HTML real, un H1, head completo (title, description, canonical, OG/Twitter, JSON-LD), sin /#/,
 * CTA al formulario existente con source "campo", sin precios ni claims inventados.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { render as rtlRender, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@/campo/entry-server";
import { CampoPage } from "@/campo/CampoPage";
import { campoCtaEvent, campoNavLinks } from "@/campo/campo-helpers";
import {
  CAMPO_STEPS,
  CAMPO_SOON,
  CAMPO_PRIVACY,
  CAMPO_SEO,
  CAMPO_URL,
  CAMPO_VIDEO,
  CAMPO_SHOW_VIDEO,
} from "@/campo/campo-content";
import { campoCopy } from "@/campo/campo-copy";
import { localizeCampoShell } from "@/campo/entry-server";
import { buildServiciosPayload, validateServiciosContact } from "@/servicios/servicios-contact";
import { CAMPO_INTENTS, CAMPO_SOURCE, SERVICIOS_INTENTS } from "@/servicios/servicios-content";
import { formLeadParams } from "@/lib/form-lead";

const root = process.cwd();
const shell = readFileSync(resolve(root, "campo/index.html"), "utf8");
const head = new DOMParser().parseFromString(shell, "text/html");
const html = render();
const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

/** Texto visible: sin los avisos solo para lector de pantalla. */
function visibleText(el: Element): string {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll(".sr-only").forEach((n) => n.remove());
  return c.textContent ?? "";
}

afterEach(() => vi.unstubAllEnvs());

describe("/campo/ head (campo/index.html)", () => {
  it("title ≤ 60, description ≤ 160, y coinciden con CAMPO_SEO", () => {
    expect(head.title).toBe(CAMPO_SEO.title);
    expect(CAMPO_SEO.title.length).toBeLessThanOrEqual(60);
    const desc = head.querySelector('meta[name="description"]')!.getAttribute("content")!;
    expect(desc).toBe(CAMPO_SEO.description);
    expect(desc.length).toBeLessThanOrEqual(160);
  });

  it("incluye las palabras clave objetivo en title, description o texto visible", () => {
    const text = `${CAMPO_SEO.title} ${CAMPO_SEO.description} ${doc.body.textContent}`.toLowerCase();
    for (const kw of ["recolección de datos de terreno", "trabajo de campo", "privacidad"]) {
      expect(text, kw).toContain(kw);
    }
    expect(CAMPO_SEO.keywords).toContain("app recolección de datos de terreno");
    expect(CAMPO_SEO.title.toLowerCase()).toContain("app de recolección de datos de terreno");
    // «investigación en terreno» (CAMPO_SEO.keywords), frase fijada por PO: exacta en el texto visible de la página.
    expect(CAMPO_SEO.keywords).toContain("investigación en terreno");
    const visible = (doc.body.textContent ?? "").toLowerCase();
    expect(visible).toContain("investigación en terreno");
    expect(doc.querySelector('[data-audience="Periodismo"]')!.textContent).toContain(
      "Todos los reporteros llenan las mismas fichas en cada investigación en terreno."
    );
  });

  it("un canonical propio, robots index y OG/Twitter completos", () => {
    const canon = head.querySelectorAll('link[rel="canonical"]');
    expect(canon).toHaveLength(1);
    expect(canon[0].getAttribute("href")).toBe(CAMPO_URL);
    expect(head.querySelector('meta[name="robots"]')!.getAttribute("content")).toBe("index, follow");
    const og = (p: string) => head.querySelector(`meta[property="${p}"]`)?.getAttribute("content");
    expect(og("og:url")).toBe(CAMPO_URL);
    expect(og("og:title")).toBe(CAMPO_SEO.title);
    expect(og("og:description")).toBe(CAMPO_SEO.description);
    expect(og("og:image")).toBe(CAMPO_SEO.ogImage);
    expect(og("og:locale")).toBe("es_CL");
    const tw = (n: string) => head.querySelector(`meta[name="${n}"]`)?.getAttribute("content");
    expect(tw("twitter:card")).toBe("summary_large_image");
    expect(tw("twitter:title")).toBe(CAMPO_SEO.title);
    expect(tw("twitter:image")).toBe(CAMPO_SEO.ogImage);
    // la imagen OG existe en public/
    expect(existsSync(resolve(root, "public/images/campo/og-campo-1200.png"))).toBe(true);
  });

  it("JSON-LD SoftwareApplication sin precio inventado + BreadcrumbList", () => {
    const blocks = [...head.querySelectorAll('script[type="application/ld+json"]')].map((n) =>
      JSON.parse(n.textContent!)
    );
    const app = blocks.find((b) => b["@type"] === "SoftwareApplication");
    expect(app).toBeTruthy();
    expect(app.name).toBe("Campo");
    expect(app.url).toBe(CAMPO_URL);
    expect(app.applicationCategory).toBe("BusinessApplication");
    expect(app).not.toHaveProperty("offers");
    expect(JSON.stringify(app)).not.toMatch(/price|aggregateRating|review/i);
    expect(app.description).toContain("periodismo, agencias y auditorías");
    expect(app.description).toContain("Tus datos quedan en el dispositivo o en tu infraestructura");
    expect(app.description).toContain("Se instala en tu infraestructura y con tu dominio");
    expect(app.description).not.toMatch(/B2B|nube/i);
    expect(app.audience.audienceType).toBe("Periodismo, agencias y auditorías");
    const bc = blocks.find((b) => b["@type"] === "BreadcrumbList");
    expect(bc.itemListElement.map((i: { item: string }) => i.item)).toEqual(["https://vientonorte.io/", CAMPO_URL]);
  });

  it("tiene el outlet de prerender y el root de la entrada", () => {
    expect(shell).toContain("<!--ssr-outlet-->");
    expect(shell).toContain('id="campo-root"');
    expect(shell).toContain("/src/campo/entry-client.tsx");
  });
});

describe("/campo/ prerender (react-dom/server)", () => {
  it("un único H1 con la keyword principal", () => {
    const h1 = doc.querySelectorAll("h1");
    expect(h1).toHaveLength(1);
    expect(h1[0].textContent).toBe("App de recolección de datos de terreno");
  });

  it("el hero se alinea a la calidad de la data y no promete export ni nube", () => {
    const hero = doc.querySelector('[data-section="hero"]')!;
    const t = hero.textContent!;
    expect(t).toContain("Tu equipo sigue el mismo protocolo en terreno.");
    expect(t).toContain("Los datos quedan completos y comparables.");
    expect(t).toContain("Campo es una app web para registrar entrevistas y evidencias en terreno, con el protocolo que tú defines.");
    expect(t).toContain("Para equipos de periodismo, agencias y auditorías.");
    expect(t).toContain("Tus datos quedan en tu dispositivo o en tu infraestructura. Viento Norte no los guarda.");
    expect(t).not.toMatch(/estandarizad|parejo|\bVN\b/i);
    const buttons = [...hero.querySelectorAll("a, button")].map((b) => b.textContent!.trim());
    expect(buttons).toContain("Pide una cotización");
    expect(buttons).toContain("Ver cómo cuidamos tus datos");
    expect(t).toMatch(/a cotizar/i);
    expect(t).not.toMatch(/nube|Figma|Miro|\.docx|export/i);
    expect(t).not.toContain("adónde va la data");
    expect(t).not.toMatch(/\d+\s?%|US\$|USD|CLP/);
  });

  it("migas de pan: Inicio / Campo", () => {
    const crumbs = [...doc.querySelectorAll('nav[aria-label="Breadcrumb"] li')].map((li) => li.textContent);
    expect(crumbs).toEqual(["Inicio", "Campo"]);
  });

  it("arriba «Cómo funciona» en 3 pasos: tu equipo define, cada investigador captura, los datos se quedan contigo", () => {
    const steps = [...doc.querySelectorAll("#como-funciona [data-step] h3")].map((h) => visibleText(h));
    expect(steps).toEqual([
      "Define tu protocolo",
      "Captura igual en terreno",
      "Los datos se quedan contigo",
    ]);
    const sec = doc.getElementById("como-funciona")!.textContent!;
    expect(sec).toContain("Lo armas en Google Docs o Sheets.");
    expect(sec).toContain("Cada investigador registra los datos con el mismo formato.");
    expect(sec).toContain("Se quedan en el dispositivo o en tu infraestructura.");
    expect(CAMPO_STEPS.items).toHaveLength(3);
    // «Quién hace qué» se fusionó con «Cómo funciona»: una sola sección, justo después del hero
    const ids = [...doc.querySelectorAll("main > section")].map((s) => s.id);
    expect(ids).not.toContain("quien-hace-que");
    expect(ids.filter((id) => id === "como-funciona")).toHaveLength(1);
    expect(ids.indexOf("como-funciona")).toBe(1);
    expect(ids.indexOf("como-funciona")).toBeLessThan(ids.indexOf("privacidad"));
    expect(doc.body.textContent).not.toContain("Las personas consienten");
  });

  it("la privacidad es la sección principal: VN no guarda; nada de lo que viene se mezcla ahí", () => {
    const sec = doc.getElementById("privacidad")!;
    expect(sec.querySelector("h2")!.textContent).toBe("Privacidad desde el diseño");
    const t = sec.textContent!;
    expect(t).toContain("Viento Norte no guarda tus datos de terreno");
    expect(t).toContain("Se quedan en tu dispositivo o en tu infraestructura");
    // sin la etiqueta editorial «Lo central de Campo»: el H2 es lo primero de la sección
    expect(t.startsWith("Privacidad desde el diseño")).toBe(true);
    expect(t).not.toContain("Lo central de Campo");
    expect(t).not.toMatch(/Figma|Miro|invitación|nube/);
    expect(sec.querySelectorAll("[data-privacidad]")).toHaveLength(CAMPO_PRIVACY.items.length);
  });

  it("un solo bloque «Próximamente» con exportaciones, invitación y nube; nada como si ya existiera", () => {
    const blocks = [...doc.querySelectorAll("main h2")].filter((h) => /próximamente/i.test(h.textContent ?? ""));
    expect(blocks).toHaveLength(1);
    const sec = doc.getElementById("proximamente")!;
    expect(sec.querySelector("h2")!.textContent).toBe("Próximamente");
    const t = sec.textContent!;
    expect(t).toContain("Estas funciones todavía no están disponibles.");
    expect(t).toContain("Figma (SVG o PNG)");
    expect(t).toContain("Miro (tabla o notas adhesivas)");
    expect(t).toContain("Google Docs (archivo .docx)");
    expect(t).not.toMatch(/stickies/);
    expect(t).not.toMatch(/\.fig\b/);
    expect(t).toContain("Acceso solo por invitación");
    expect(t).toContain("invitará a cada investigador");
    expect(t).toContain("No habrá registro abierto.");
    expect(t).toContain("Conexión a la nube de tu empresa");
    expect(t).toContain("Se conectará a la nube de tu empresa solo con la autorización de cada investigador.");
    expect(sec.querySelectorAll("[data-soon]")).toHaveLength(3);
    expect(CAMPO_SOON.items).toHaveLength(3);
    // fuera del bloque no se nombran Figma, Miro, Docs (.docx) ni la nube
    const rest = [...doc.querySelectorAll("main > section")]
      .filter((s) => s.id !== "proximamente")
      .map((s) => s.textContent)
      .join(" ");
    expect(rest).not.toMatch(/Figma|Miro|\.docx|nube/);
    expect(doc.querySelector("[data-campo-roadmap]")).toBeNull();
    expect(sec.querySelector("a")).toBeNull();
  });

  it("precio «A cotizar», sin precios, cifras, testimonios ni logos inventados", () => {
    const text = doc.body.textContent!;
    expect(text).toMatch(/a cotizar/i);
    expect(text).not.toMatch(/US\$|USD|CLP|UF\b|\$\s?\d|\d+\s?%|testimonio|clientes que confían/i);
    // el mockup del teléfono es HTML/CSS con datos de ejemplo: la única imagen raster es el póster estático
    // de la sección del video (video oculto por CAMPO_SHOW_VIDEO)
    const imgs = [...doc.querySelectorAll("main img")];
    expect(imgs).toHaveLength(1);
    expect(imgs[0].hasAttribute("data-campo-poster")).toBe(true);
    expect(doc.querySelector("main [data-campo-phone][role='img']")).not.toBeNull();
  });

  it("si menciona export o envío cifrado desde el celular, lo marca en desarrollo", () => {
    const text = doc.body.textContent!;
    const hits = [...text.matchAll(/.{0,80}(export\w*\s+cifrad|env[ií]o\s+cifrad|cifrad\w*\s+desde).{0,80}/gi)].map((m) => m[0]);
    for (const hit of hits) {
      expect(hit, hit).toMatch(/en desarrollo/i);
    }
    // Hoy no se nombra: la data «queda en el dispositivo» no es un export cifrado.
    expect(hits).toHaveLength(0);
    expect(text).not.toMatch(/cifrad/i);
  });

  it("sin notas internas; «Cómo trabajamos juntos» con 3 ítems (precio, entregable y plazos, instalación)", () => {
    const text = doc.body.textContent!;
    expect(text).not.toMatch(/ya puedes|ya está|lanzamiento|disponible ya/i);
    expect(text).not.toMatch(/en desarrollo/i);
    expect(text).not.toMatch(/Autoría|Asesoría o freelance|Más adelante/);
    expect(doc.querySelector("[data-campo-status]")).toBeNull();
    const terms = [...doc.querySelectorAll("#como-trabajamos li p")].map((p) => p.textContent);
    expect(terms).toEqual([
      "Lo cotizamos según el tamaño de tu equipo y la instalación.",
      "Antes de empezar, acordamos por escrito qué entregamos y cuándo.",
      "Instalamos Campo en tu infraestructura y con tu dominio.",
    ]);
    const titles = [...doc.querySelectorAll("#como-trabajamos li h3")].map((h) => h.textContent);
    expect(titles).toEqual(["Cómo se define el precio", "Alcance y plazos por escrito", "Instalación en tu infraestructura"]);
    expect(text).toContain("Quiero Campo para mi equipo");
    expect(text).toContain("Quiero saber de las próximas funciones");
    expect(text).toContain("Otra consulta");
    expect(text).toContain("Qué investiga tu equipo, cuántas personas van a terreno y qué datos recogen (mínimo 10 caracteres).");
    expect(text).toContain("Te respondemos en 2 días hábiles");
    expect(text).toContain("Cuéntanos de tu equipo");
    expect(text).toContain("Dinos con qué equipo trabajas y qué datos recoges.");
    expect(text).not.toContain("equipos B2B");
    expect(text).not.toMatch(/\.fig\b/);
    expect(doc.querySelectorAll("[data-audience]")).toHaveLength(3);
  });

  it("sin /#/, sin /s/, sin placeholders; solo enlaces internos reales o mailto", () => {
    const hrefs = [...doc.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    for (const h of hrefs) {
      expect(h, h).not.toMatch(/\/#\/|^#\/|\/s\//);
      const allowed = /^(\/|#|mailto:contacto@vientonorte\.io)/.test(h);
      expect(allowed, h).toBe(true);
    }
    expect(doc.querySelector("[data-placeholder]")).toBeNull();
    expect(html).not.toMatch(/\[TODO/i);
  });

  it("mismo nav que las demás páginas; «Contacto» baja al formulario", () => {
    expect(campoNavLinks().map((l) => [l.label, l.href])).toEqual([
      ["Servicios", "/servicios/"],
      ["Noticias", "/noticias/"],
      ["Contacto", "#contacto"],
    ]);
  });

  it("el crédito de la música ya no está en la interfaz (vive en docs/campo/VIDEO-MUSICA.md)", () => {
    expect(doc.body.textContent).not.toMatch(/Música:|original Viento Norte/);
    expect(html).not.toMatch(/Música:|data-campo-video-credit|data-campo-music-credit/);
    expect(doc.querySelector("[data-campo-video-credit]")).toBeNull();
    const doc_ = readFileSync(resolve(root, "docs/campo/VIDEO-MUSICA.md"), "utf8");
    expect(doc_).toContain("Música: original Viento Norte");
    expect(doc_).toContain("Music: original Viento Norte");
  });

  it("video oculto (CAMPO_SHOW_VIDEO = false): 0 <video>, 0 <track>, sin .mp4/.vtt ni preload; póster ES estático con alt", () => {
    expect(CAMPO_SHOW_VIDEO).toBe(false);
    expect(CAMPO_VIDEO).not.toBeNull(); // los archivos siguen en public/videos/
    expect(doc.querySelectorAll("video, track, source[type^='video']")).toHaveLength(0);
    expect(html).not.toMatch(/\.(mp4|vtt)\b/i);
    const mediaHints = [...doc.querySelectorAll("link[rel~='preload'], link[rel~='prefetch']")].map((l) => l.getAttribute("href") ?? "");
    expect(mediaHints.filter((h) => /\.(mp4|vtt)\b/i.test(h))).toEqual([]);
    const poster = doc.querySelector("#video img[data-campo-poster]")!;
    expect(poster).not.toBeNull();
    expect(poster.getAttribute("src")).toBe("/images/campo/campo-video-poster-v4.4.webp");
    expect(poster.getAttribute("alt")).toBe(campoCopy("es").ui.posterAlt);
    expect(poster.getAttribute("alt")!.length).toBeGreaterThan(20);
    expect([poster.getAttribute("width"), poster.getAttribute("height")]).toEqual(["1280", "720"]);
    // N1: con el video oculto el título no promete un video; con el video visible vuelve «Campo en 21 segundos».
    expect(doc.querySelector("#video h2")!.textContent).toBe(CAMPO_SHOW_VIDEO ? "Campo en 21 segundos" : "Campo en una imagen");
    expect(campoCopy("es").videoCopy.heading).toBe(CAMPO_SHOW_VIDEO ? "Campo en 21 segundos" : "Campo en una imagen");
    expect(doc.querySelector("#video h2")!.textContent).not.toMatch(CAMPO_SHOW_VIDEO ? /una imagen/ : /segundos|video/i);
  });

  it("JSON-LD de /campo/ y /en/campo/ sin VideoObject ni contentUrl", () => {
    for (const shellHtml of [shell, localizeCampoShell(shell, "en")]) {
      const ld = [...shellHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      expect(ld.length).toBeGreaterThan(0);
      expect(ld.join(" ")).not.toMatch(/VideoObject|contentUrl/);
    }
  });

  it("la transcripción del video sigue accesible, solo sin el prefijo «Resumen en texto:»", () => {
    const tr = doc.querySelector("#video figcaption [data-campo-video-transcript]")!;
    expect(visibleText(tr)).toBe("Defines tu protocolo en Google Docs o Sheets y tu equipo registra los datos igual en terreno.");
    expect(tr.closest("figure")!.querySelector("img[data-campo-poster]")).not.toBeNull();
    expect(doc.querySelector("#video figcaption")!.textContent).not.toMatch(/Resumen en texto|Sin voz|Música/);
  });

  it("«Así se ve Campo»: pie corto, 5 secciones con su descripción y bloque «Versión local» sin «gratis» ni «sin cobro»", () => {
    const sec = doc.getElementById("asi-se-ve")!;
    expect(sec.querySelector("h2 + p")!.textContent).toBe(
      "Pantalla «Mis estudios», con datos de ejemplo. La app tiene cinco secciones: Estudios, Campo, Registro, Evidencias y Guía."
    );
    const items = [...sec.querySelectorAll("[data-campo-sections] li")].map((li) => [
      li.querySelector("strong")!.textContent,
      li.querySelector("span:last-child")!.textContent,
    ]);
    expect(items).toEqual([
      ["Estudios", "Tu historial de estudios y plantillas para partir."],
      ["Campo", "Elige la herramienta que vas a usar en terreno."],
      ["Registro", "Activa micrófono y grabación, inicia tareas y toma notas de campo."],
      ["Evidencias", "Los datos que reúnes en terreno, en un solo lugar."],
      ["Guía", "Tu perfil, la introducción y las preguntas frecuentes."],
    ]);
    const local = sec.querySelector("[data-campo-local-version]")!;
    expect(local.textContent).toBe(
      "Versión local: funciona solo en tu dispositivo, sin personalización y con la privacidad configurada por defecto."
    );
    expect(sec.textContent).not.toMatch(/gratis|\bfree\b|sin cobro|sin costo/i);
    expect(sec.textContent).not.toMatch(/aparato|esa versión|conexiones extra/i);
  });

  it("sin rastro de la voz sintética en la página ni en los textos del video", () => {
    // El patrón se arma por partes para que ningún archivo de src/ contenga esos nombres.
    expect(html).not.toMatch(new RegExp(["pi" + "per", "shar" + "vard", "hi-fi" + " tts"].join("|"), "i"));
    expect(html).not.toMatch(/Voz:/);
    expect(doc.querySelector("#video figcaption")!.textContent).not.toMatch(/con voz/i);
  });

  it("archivos del video: mp4 ≤ 3 MB, poster y VTT existen; VTT con el texto del guion («Docs», no «DOX»), cues en orden y ≤ 21 s", () => {
    const size = statSync(resolve(root, "public/videos/campo-20s-horizontal-v4.4.mp4")).size;
    expect(size).toBeLessThanOrEqual(3 * 1024 * 1024);
    expect(existsSync(resolve(root, "public/images/campo/campo-video-poster-v4.4.webp"))).toBe(true);
    const cues = (lang: "es" | "en") => {
      const vtt = readFileSync(resolve(root, `public/videos/campo-20s-v4.4.${lang}.vtt`), "utf8");
      expect(vtt.startsWith(`WEBVTT\nLanguage: ${lang}`)).toBe(true);
      const toS = (t: string) => {
        const [h, m, rest] = t.split(":");
        return Number(h) * 3600 + Number(m) * 60 + Number(rest);
      };
      return [...vtt.matchAll(/(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})(?:[^\n]*)\n([^\n]+)/g)].map((m) => ({
        start: toS(m[1]),
        end: toS(m[2]),
        text: m[3],
      }));
    };
    const es = cues("es");
    const en = cues("en");
    expect(es).toHaveLength(7);
    // la nota de estado «Y el envío, cifrado, desde el celular. En desarrollo.» se eliminó (M8)
    expect(es[5].end).toBe(18.13);
    expect(en.map((c) => [c.start, c.end])).toEqual(es.map((c) => [c.start, c.end]));
    es.forEach((c, i) => {
      expect(c.end).toBeGreaterThan(c.start);
      expect(c.end).toBeLessThanOrEqual(21);
      if (i) expect(c.start).toBeGreaterThanOrEqual(es[i - 1].end);
    });
    const esText = es.map((c) => c.text).join(" ");
    expect(esText).toContain("Pronto: exportar a Figma, Miro y Docs.");
    expect(esText).not.toMatch(/cifrad|en desarrollo|estandarizad|data\b|hablemos/i);
    expect(esText).not.toMatch(/DOX/i);
    const enText = en.map((c) => c.text).join(" ");
    expect(enText).not.toMatch(/[áéíóúñ¿¡]|DOX/i);
    expect(enText).toContain("Coming soon: export to Figma, Miro and Docs.");
    expect(enText).not.toMatch(/encrypted|in development|standardized|let's talk/i);
  });

  it("respeta base /qa/ en el nav", () => {
    vi.stubEnv("BASE_URL", "/qa/");
    const qa = new DOMParser().parseFromString(`<body>${render()}</body>`, "text/html");
    const hrefs = [...qa.querySelectorAll(".nav-desktop-only ul a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/qa/servicios/");
  });
});

describe("/campo/ CTA y formulario (worker existente, sin cambios)", () => {
  it("el CTA primario va al formulario de la página y lleva marca GTM", () => {
    const cta = doc.querySelector('[data-campo-cta="hablemos"]')!;
    expect(cta.getAttribute("href")).toBe("#contacto");
    expect(cta.getAttribute("data-campo-pos")).toBe("hero");
    expect(doc.getElementById("contacto")).not.toBeNull();
    expect(campoCtaEvent(cta)).toEqual({ label: "hablemos", position: "hero" });
    expect(campoCtaEvent(doc.querySelector("h1"))).toBeNull();
  });

  it("el formulario identifica Campo: source = campo y opciones propias", () => {
    const form = doc.querySelector("form")!;
    expect(form.getAttribute("data-source")).toBe("campo");
    expect(form.querySelector('input[name="source"]')!.getAttribute("value")).toBe("campo");
    const radios = [...form.querySelectorAll('input[name="intent"]')].map((i) => i.getAttribute("value"));
    expect(radios).toEqual([...CAMPO_INTENTS]);
    expect(form.getAttribute("data-endpoint")).toBe("https://contact.vientonorte.io/api/contact");
  });

  it("payload al worker: source campo (≤40) e intent de Campo (≤80); validación acepta solo sus opciones", () => {
    const values = {
      nombre: "Ana",
      correo: "ana@agencia.cl",
      empresa: "Agencia",
      intent: CAMPO_INTENTS[0],
      detalle: "Queremos estandarizar el trabajo de campo.",
      consent: true,
      gotcha: "",
    };
    expect(validateServiciosContact(values, undefined, CAMPO_INTENTS)).toEqual({});
    expect(validateServiciosContact(values).intent).toBeTruthy(); // por defecto solo las de /servicios/
    const payload = buildServiciosPayload(values, CAMPO_SOURCE, null, 1);
    expect(payload.source).toBe("campo");
    expect(payload.intent).toBe("App Campo para mi equipo");
    expect(payload.intent.length).toBeLessThanOrEqual(80);
    expect((SERVICIOS_INTENTS as readonly string[]).includes(payload.intent)).toBe(false);
    // generate_lead: form_id y topic sin PII
    const lead = formLeadParams({ formId: CAMPO_SOURCE, topic: values.intent }, null);
    expect(lead.form_id).toBe("campo");
    expect(lead.topic).toBe("App Campo para mi equipo");
  });

  it("al enviar, hace POST al relay con source campo", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal("fetch", fetchMock);
    rtlRender(<CampoPage />);
    fireEvent.change(screen.getByLabelText(/Nombre/), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText(/Correo/), { target: { value: "ana@agencia.cl" } });
    fireEvent.change(screen.getByLabelText(/Cuéntanos más/), { target: { value: "Queremos estandarizar el campo." } });
    fireEvent.click(screen.getByLabelText(/Acepto que Viento Norte/));
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://contact.vientonorte.io/api/contact");
    const body = JSON.parse(init.body);
    expect(body.source).toBe("campo");
    expect(body.intent).toBe("App Campo para mi equipo");
    vi.unstubAllGlobals();
  });

  it("cada CTA empuja un evento click_campo_cta al dataLayer (GTM), sin PII", () => {
    window.dataLayer = [];
    Element.prototype.scrollIntoView = vi.fn(); // jsdom no lo implementa
    rtlRender(<CampoPage />);
    fireEvent.click(document.querySelector('[data-campo-cta="hablemos"]')!);
    fireEvent.click(document.querySelector('[data-campo-cta="privacidad"]')!);
    const events = (window.dataLayer as Record<string, unknown>[]).filter((e) => e.event === "click_campo_cta");
    expect(events.map((e) => [e.label, e.position])).toEqual([
      ["hablemos", "hero"],
      ["privacidad", "hero"],
    ]);
    expect(JSON.stringify(events)).not.toMatch(/@/);
  });
});
