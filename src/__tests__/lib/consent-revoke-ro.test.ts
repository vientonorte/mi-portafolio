// @vitest-environment-options {"url":"https://ro.vientonorte.io/"}
import { describe, expect, it } from "vitest";
import { acceptConsent, rejectConsent, isConsentGranted } from "@/lib/consent";

/**
 * TL B3: al revocar se borran TODAS las cookies de GA/Ads, incluida `_gid`, tanto host-only como
 * en el dominio padre `.vientonorte.io`. Host de esta prueba: ro.vientonorte.io.
 */
const GA_LIKE = ["_ga", "_ga_TESTABC123", "_gid", "_gat", "_gat_gtag_G_TESTABC123", "_gcl_au", "_gcl_aw", "_gac_UA_1"];

function names(): string[] {
  return document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter(Boolean);
}

describe("revocar en ro.vientonorte.io", () => {
  it("borra _gid (y _ga*, _gat*, _gcl*, _gac*) en el host y en .vientonorte.io; deja las demás", () => {
    expect(location.hostname).toBe("ro.vientonorte.io");
    for (const n of GA_LIKE) {
      document.cookie = `${n}=1; path=/; domain=.vientonorte.io`;
    }
    document.cookie = "_gid=host-only; path=/";
    document.cookie = "theme=dark; path=/";
    expect(names()).toContain("_gid");

    acceptConsent();
    rejectConsent();

    const left = names();
    for (const n of GA_LIKE) expect(left, n).not.toContain(n);
    expect(left).not.toContain("_gid");
    expect(left).toContain("theme");
    expect(isConsentGranted()).toBe(false);
  });
});
