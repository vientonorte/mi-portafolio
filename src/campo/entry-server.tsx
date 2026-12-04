import { renderToString } from "react-dom/server";
import { CampoPage } from "./CampoPage";

/** Prerender /campo/ (build) — el cliente hidrata con hydrateRoot. */
export function render(): string {
  return renderToString(<CampoPage />);
}
