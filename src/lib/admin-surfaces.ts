/** Hub Option A: cards → subdominios. Calendar Método Ro 18 ago. Sin iframe.
 * 2026-12-16: la tarjeta del subdominio de finanzas se retiró (Finanzas VN deprecado por Rö 16-dic). */

export const CONTACT_URL = "https://contact.vientonorte.io/api/health";
export const CONTACT_HEALTH_URL = "https://contact.vientonorte.io/api/health";

export type ContactSurface = {
  ok: boolean | null;
  evidence: string;
};

export async function fetchContactHealth(
  fetcher: typeof fetch = fetch
): Promise<ContactSurface> {
  try {
    const res = await fetcher(CONTACT_HEALTH_URL, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, evidence: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { ok?: unknown };
    return {
      ok: data?.ok === true,
      evidence: data?.ok === true ? "ok" : "not ok",
    };
  } catch {
    return { ok: null, evidence: "NO DATO" };
  }
}
