import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Navigation } from "@/components/organisms/Navigation";
import {
  CookieConsentBanner,
  CookiePreferencesLink,
} from "@/components/molecules/CookieConsentBanner";
import { LanguageProvider } from "@/lib/LanguageContext";
import { LANGUAGE_STORAGE_KEY } from "@/lib/language-storage";
import { staticLanguageSwitch } from "@/lib/static-locale";
import {
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  hasConsentChoice,
  hasConsentSurface,
} from "@/lib/consent";

/**
 * «Preferencias de cookies» (TL 9-dic, #421): estos tests RENDERIZAN los componentes (menú,
 * header, aviso); no leen el código fuente. Cada test parte de cero: sin elección guardada,
 * sin idioma guardado y con <html lang="es">, así el inglés de un test no se filtra al siguiente.
 */

/**
 * El mock global de motion crea un componente nuevo en cada render (el header se remonta y el
 * botón del menú deja de ser el mismo nodo). Aquí los componentes son estables, como en producción,
 * para poder comprobar que el foco vuelve al mismo botón.
 */
vi.mock("motion/react", async () => {
  const React = await import("react");
  const cache = new Map<string, unknown>();
  const motion = new Proxy(
    {},
    {
      get: (_t, tag: string) => {
        if (!cache.has(tag)) {
          const C = ({ children, ...rest }: Record<string, unknown>) => {
            const dom: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(rest)) {
              if (!["initial", "animate", "exit", "variants", "transition", "whileInView", "whileHover", "whileTap", "viewport", "layout", "layoutId"].includes(k)) dom[k] = v;
            }
            return React.createElement(tag, dom, children as React.ReactNode);
          };
          cache.set(tag, C);
        }
        return cache.get(tag);
      },
    }
  );
  const value = { get: () => 0, getPrevious: () => 0, set: () => {}, on: () => () => {} };
  return {
    motion,
    useInView: () => true,
    useReducedMotion: () => false,
    useScroll: () => ({ scrollY: value, scrollYProgress: value }),
    useSpring: () => value,
    useMotionValueEvent: () => {},
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  };
});

const staticLinks = [
  { id: "servicios", label: "Servicios", href: "/servicios/" },
  { id: "contacto", label: "Contacto", href: "#contacto" },
];

function addMount() {
  if (!document.getElementById("vn-consent-mount")) {
    const mount = document.createElement("div");
    mount.id = "vn-consent-mount";
    mount.setAttribute("data-consent-mount", "");
    document.body.prepend(mount);
  }
}

beforeEach(() => {
  localStorage.removeItem(CONSENT_STORAGE_KEY);
  localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  document.documentElement.lang = "es";
  addMount();
});

afterEach(() => {
  cleanup();
  document.getElementById("vn-consent-mount")?.remove();
  document.getElementById("main")?.remove();
  localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  document.documentElement.lang = "es";
});

function saveChoice(analytics: boolean, ads: boolean) {
  localStorage.setItem(
    CONSENT_STORAGE_KEY,
    JSON.stringify({ analytics, ads, ts: 1, version: CONSENT_VERSION })
  );
}

function StaticPage({ locale = "es" as "es" | "en" }) {
  return (
    <>
      <Navigation
        staticLinks={staticLinks}
        staticHomeHref="/"
        staticLanguageSwitch={staticLanguageSwitch("/servicios/", locale)}
      />
      <main id="main" tabIndex={-1}>
        <p>contenido</p>
      </main>
      <CookieConsentBanner locale={locale} />
    </>
  );
}

async function openMenu(locale: "es" | "en") {
  const open = screen.getByRole("button", {
    name: locale === "en" ? "Open navigation menu" : "Abrir menú de navegación",
  });
  fireEvent.click(open);
  return { open, dialog: await screen.findByRole("dialog") };
}

describe("menú móvil: «Preferencias de cookies» (superficie estática, como /servicios/)", () => {
  it("el ítem aparece en el menú, lo cierra y reabre el aviso con el foco en él", async () => {
    saveChoice(true, true); // ya eligió: el aviso arranca cerrado
    render(<StaticPage />);
    expect(screen.queryByRole("region", { name: "Cookies de medición" })).toBeNull();

    const { dialog } = await openMenu("es");
    const item = within(dialog).getByRole("button", { name: "Preferencias de cookies" });
    fireEvent.click(item);

    const banner = await screen.findByRole("region", { name: "Cookies de medición" });
    expect(screen.queryByRole("dialog")).toBeNull(); // el menú se cerró
    // El foco llega en el efecto de apertura, después de montar el aviso.
    await waitFor(() => expect(document.activeElement).toBe(banner));
  });

  it("elegir devuelve el foco al botón del menú (disparador), no al tope de la página", async () => {
    saveChoice(true, true);
    render(<StaticPage />);
    const { open, dialog } = await openMenu("es");
    fireEvent.click(within(dialog).getByRole("button", { name: "Preferencias de cookies" }));
    await screen.findByRole("region", { name: "Cookies de medición" });

    fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));

    expect(screen.queryByRole("region", { name: "Cookies de medición" })).toBeNull();
    expect(JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY)!)).toMatchObject({
      analytics: false,
      ads: false,
    });
    expect(document.activeElement).toBe(open);
    expect(document.activeElement).not.toBe(document.body);
  });

  it("sin el aviso montado (#vn-consent-mount) el ítem no se muestra", async () => {
    document.getElementById("vn-consent-mount")?.remove();
    expect(hasConsentSurface()).toBe(false);
    render(<StaticPage />);
    const { dialog } = await openMenu("es");
    expect(within(dialog).queryByRole("button", { name: "Preferencias de cookies" })).toBeNull();
    // el resto de los enlaces rápidos sigue ahí
    expect(within(dialog).getByRole("link", { name: /Privacidad/i })).toBeInTheDocument();
  });

  it("en inglés el ítem y el aviso salen en inglés", async () => {
    saveChoice(true, true);
    render(<StaticPage locale="en" />);
    const { dialog } = await openMenu("en");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cookie preferences" }));
    const banner = await screen.findByRole("region", { name: "Measurement cookies" });
    expect(within(banner).getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(within(banner).getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(within(banner).getByRole("link", { name: "Privacy policy" })).toBeInTheDocument();
  });

  it("el test anterior no deja inglés: el siguiente parte en español", async () => {
    expect(document.documentElement.lang).toBe("es");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    saveChoice(true, true);
    render(<StaticPage />);
    const { dialog } = await openMenu("es");
    expect(within(dialog).getByRole("button", { name: "Preferencias de cookies" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Cookie preferences" })).toBeNull();
  });
});

describe("header desktop de la SPA (home, /sobre-mi/, /contacto/): sin footer, hay botón", () => {
  function SpaPage() {
    return (
      <LanguageProvider>
        <MemoryRouter initialEntries={["/"]}>
          <Navigation />
          <main id="main" tabIndex={-1} />
          <CookieConsentBanner />
        </MemoryRouter>
      </LanguageProvider>
    );
  }

  it("el header tiene un botón «Preferencias de cookies» que reabre el aviso y devuelve el foco", async () => {
    saveChoice(true, true);
    render(<SpaPage />);
    const header = screen.getByRole("banner");
    const button = within(header).getByRole("button", { name: "Preferencias de cookies" });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    const banner = await screen.findByRole("region", { name: "Cookies de medición" });
    expect(document.activeElement).toBe(banner);

    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(screen.queryByRole("region", { name: "Cookies de medición" })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("sin el aviso montado el header no muestra el botón", () => {
    document.getElementById("vn-consent-mount")?.remove();
    saveChoice(true, true);
    render(<SpaPage />);
    expect(
      within(screen.getByRole("banner")).queryByRole("button", { name: "Preferencias de cookies" })
    ).toBeNull();
  });
});

describe("foco al elegir y estado parcial", () => {
  it("primera visita: elegir deja el foco en <main>, no se pierde al tope", () => {
    render(
      <>
        <main id="main" tabIndex={-1}>
          <p>contenido</p>
        </main>
        <CookieConsentBanner />
      </>
    );
    const accept = screen.getByRole("button", { name: "Aceptar" });
    accept.focus();
    fireEvent.click(accept);
    expect(screen.queryByRole("region", { name: "Cookies de medición" })).toBeNull();
    expect(document.activeElement).toBe(document.getElementById("main"));
  });

  it("el enlace «Preferencias de cookies» del footer reabre el aviso y recupera el foco al elegir", async () => {
    saveChoice(false, false);
    render(
      <>
        <main id="main" tabIndex={-1} />
        <CookiePreferencesLink />
        <CookieConsentBanner />
      </>
    );
    const link = screen.getByRole("button", { name: "Preferencias de cookies" });
    link.focus();
    fireEvent.click(link);
    await screen.findByRole("region", { name: "Cookies de medición" });
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(document.activeElement).toBe(link);
  });

  it("estado parcial (analytics sí, ads no): no cuenta como elección y el aviso se muestra", async () => {
    saveChoice(true, false);
    expect(hasConsentChoice()).toBe(false);
    render(<CookieConsentBanner />);
    expect(await screen.findByRole("region", { name: "Cookies de medición" })).toBeInTheDocument();
  });

  it("estado parcial inverso (ads sí, analytics no) también muestra el aviso", async () => {
    saveChoice(false, true);
    expect(hasConsentChoice()).toBe(false);
    render(<CookieConsentBanner />);
    expect(await screen.findByRole("region", { name: "Cookies de medición" })).toBeInTheDocument();
  });

  it("elegir desde un estado parcial lo reemplaza por una elección completa", async () => {
    saveChoice(true, false);
    render(<CookieConsentBanner />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));
    });
    expect(hasConsentChoice()).toBe(true);
    expect(JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY)!)).toMatchObject({
      analytics: false,
      ads: false,
    });
  });
});
