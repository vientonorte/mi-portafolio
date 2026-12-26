import { sitePrivacyHref } from "../../lib/site-nav";
import { cn } from "../../lib/utils";

/** Copy exacto aprobado por PO (4-dic-2026). No editar sin su OK. */
export const PRIVACY_NOTICE_BEFORE =
  "Tu correo y tu mensaje solo se usan para responderte. No los compartimos ni los usamos para publicidad. Medimos visitas y conversiones de forma agregada con Google Analytics y Google Ads. Más detalles en nuestra ";
export const PRIVACY_NOTICE_LINK = "Política de privacidad";
/** PO 9-dic (texto legal aprobado): «Ley 19.628 (y Ley 21.719 desde octubre de 2027)». */
export const PRIVACY_NOTICE_AFTER = " · Ley 19.628 (y Ley 21.719 desde octubre de 2027).";

/** Traducción fiel del aviso para /en/servicios/. La política enlazada está en español. */
export const PRIVACY_NOTICE_BEFORE_EN =
  "We use your data only to reply to your request. We do not share it with third parties or use it for advertising. You can request access, correction or deletion at any time by writing to contacto@vientonorte.io. More details in our ";
export const PRIVACY_NOTICE_LINK_EN = "Privacy policy";
export const PRIVACY_NOTICE_AFTER_EN = " · Law 19.628 (and Law 21.719 from October 2027). The policy is in Spanish.";

/** Promesa de respuesta unificada (PO 4-dic-2026): mismo texto en el embudo de la home y en el éxito del formulario. */
export const CONTACT_RESPONSE_SLA = "Respuesta en 2 días hábiles";
export const CONTACT_RESPONSE_SLA_EN = "Reply within 2 business days";
/** Value corto solo para chips de métricas {value, label: Respuesta/Reply/Response}. */
export const CONTACT_RESPONSE_SLA_SHORT = "2 días hábiles";
export const CONTACT_RESPONSE_SLA_SHORT_EN = "2 business days";

/** Mensaje de éxito de los formularios (PO 13-oct + unificación de SLA 4-dic). */
export const CONTACT_SUCCESS_MESSAGE = `Recibimos tu mensaje. ${CONTACT_RESPONSE_SLA}.`;
export const CONTACT_SUCCESS_MESSAGE_EN = `We received your message. ${CONTACT_RESPONSE_SLA_EN}.`;

/** Aviso de privacidad bajo el botón Enviar de cada formulario. Enlaza a /privacidad/. */
export function PrivacyNotice({
  id,
  className,
  locale = "es",
}: {
  id?: string;
  className?: string;
  locale?: "es" | "en";
}) {
  const en = locale === "en";
  return (
    <p id={id} className={cn("text-xs leading-relaxed text-muted-foreground", className)} data-privacy-notice>
      {en ? PRIVACY_NOTICE_BEFORE_EN : PRIVACY_NOTICE_BEFORE}
      <a
        href={sitePrivacyHref()}
        className="text-primary underline underline-offset-2 hover:opacity-90"
        data-privacy-link
      >
        {en ? PRIVACY_NOTICE_LINK_EN : PRIVACY_NOTICE_LINK}
      </a>
      {en ? PRIVACY_NOTICE_AFTER_EN : PRIVACY_NOTICE_AFTER}
    </p>
  );
}
