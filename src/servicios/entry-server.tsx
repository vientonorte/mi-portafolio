import { renderToString } from "react-dom/server";
import { ServiciosPage } from "./ServiciosPage";
import type { StaticLocaleProps } from "../lib/static-locale";

export { localizeServiciosShell } from "./servicios-head";

/** Prerender /servicios/ y /en/servicios/ (build) — el cliente hidrata con hydrateRoot. */
export function render({ locale = "es" }: StaticLocaleProps = {}): string {
  return renderToString(<ServiciosPage locale={locale} />);
}
