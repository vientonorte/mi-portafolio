import { renderToString } from "react-dom/server";
import { CampoPage } from "./CampoPage";
import type { CampoLocale } from "./campo-copy";

/** Prerender /campo/ (es) y /en/campo/ (en) en build — el cliente hidrata con hydrateRoot. */
export function render(locale: CampoLocale = "es"): string {
  return renderToString(<CampoPage locale={locale} />);
}
