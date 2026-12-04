import { renderToString } from "react-dom/server";
import { CampoPage } from "./CampoPage";
import type { StaticLocaleProps } from "../lib/static-locale";

export { localizeCampoShell } from "./campo-head";

/** Prerender /campo/ y /en/campo/ (build) — el cliente hidrata con hydrateRoot. */
export function render({ locale = "es" }: StaticLocaleProps = {}): string {
  return renderToString(<CampoPage locale={locale} />);
}
