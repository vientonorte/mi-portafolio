import { useSyncExternalStore } from "react";
import { hasConsentSurface } from "./consent";

const noopSubscribe = () => () => {};

/**
 * ¿Hay aviso de cookies montado (#vn-consent-mount)? Se decide en el cliente, nunca en el render
 * del prerender: snapshot de servidor = false, así la hidratación coincide con el HTML (sin #418)
 * y React vuelve a renderizar con el valor real justo después de hidratar.
 */
export function useConsentSurface(): boolean {
  return useSyncExternalStore(noopSubscribe, hasConsentSurface, () => false);
}
