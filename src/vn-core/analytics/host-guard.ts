/**
 * @module host-guard
 * GTM y gtag solo cargan (y solo emiten eventos) en los hosts públicos del sitio.
 * En #432 solo están guardadas las init* (initGTM, initGA4, initGoogleAdsTag); los envíos de eventos
 * quedan guardados desde #430.
 * Allowlist por hostname: nada sale desde localhost, 127.0.0.1, `vite dev` ni `vite preview`.
 * /qa/ vive en vientonorte.io, así que sí está dentro.
 */
export const ANALYTICS_HOST_ALLOWLIST: readonly string[] = [
  "vientonorte.io",
  "www.vientonorte.io",
  "ro.vientonorte.io",
];

/** `hostname` se puede pasar para tests; por defecto, el del documento actual. */
export function isAnalyticsHost(
  hostname: string | undefined = typeof window !== "undefined" ? window.location.hostname : undefined,
): boolean {
  if (!hostname) return false;
  return ANALYTICS_HOST_ALLOWLIST.includes(hostname.toLowerCase());
}
