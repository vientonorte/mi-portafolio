import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { cn } from "../lib/utils";
import {
  CONTACT_SUCCESS_MESSAGE,
  CONTACT_SUCCESS_MESSAGE_EN,
  PrivacyNotice,
} from "../components/molecules/PrivacyNotice";import { track } from "../lib/track";
import { trackFormLead } from "../lib/form-lead";
import {
  buildServiciosPayload,
  validateServiciosContact,
  type ServiciosContactValues,
  type ServiciosFieldErrors,
} from "./servicios-contact";
import {
  CONTACT_EMAIL,
  CONTACT_ENDPOINT,
  PRIMARY_CTA_CLASS,
  SERVICIOS_FORM,
  SERVICIOS_INTENTS,
  SERVICIOS_SOURCE,
  type ServiciosIntentValue,
} from "./servicios-content";
import { SERVICIOS_FORM_EN } from "./servicios-content.en";

type Status = { kind: "idle" | "sending" | "ok" | "error"; text: string };

interface Props {
  intent: ServiciosIntentValue;
  onIntentChange: (intent: ServiciosIntentValue) => void;
  /** Mensaje para el lector de pantalla cuando una tarjeta preselecciona la opción. */
  announcement?: string;
  /** payload.source (≤40 en el worker). Default "servicios"; rubros: "web-<rubro>". */
  source?: string;
  /** Clase del botón enviar (rubros usan el gradiente AA). */
  ctaClassName?: string;
  /** /en/servicios/: etiquetas EN. Los valores de intent y form_id no cambian. */
  locale?: "es" | "en";
  /** Opciones de «¿Qué te gustaría conversar?». Default: las de /servicios/; /campo/ pasa CAMPO_INTENTS. */
  intents?: readonly ServiciosIntentValue[];
  /** Etiqueta visible por opción (otro idioma o copy de Campo). El value y el payload no cambian. */
  intentLabels?: Readonly<Record<string, string>>;
  /** Ayuda del campo «detalle» (Campo pasa la suya). Default: la del formulario de /servicios/. */
  detailHint?: string;
}

const FIELD_ORDER = ["nombre", "correo", "intent", "detalle", "consent"] as const;

export function ServiciosContactForm({
  intent,
  onIntentChange,
  announcement,
  source = SERVICIOS_SOURCE,
  ctaClassName = PRIMARY_CTA_CLASS,
  locale = "es",
  intents = SERVICIOS_INTENTS,
  intentLabels,
  detailHint,
}: Props) {
  const copy = locale === "en" ? SERVICIOS_FORM_EN : SERVICIOS_FORM;
  const uid = useId();
  const ids = {
    nombre: `${uid}-nombre`,
    correo: `${uid}-correo`,
    empresa: `${uid}-empresa`,
    intent: `${uid}-intent`,
    detalle: `${uid}-detalle`,
    consent: `${uid}-consent`,
    gotcha: `${uid}-gotcha`,
  };
  const formRef = useRef<HTMLFormElement>(null);
  /** H2 · epoch ms del montaje: el worker exige un tiempo mínimo de llenado. */
  const formStartedAt = useRef(0);
  useEffect(() => {
    // Se captura al montar (no en render: Date.now() es impuro). El front no
    // bloquea antes de 3 s; el mínimo lo aplica solo el worker.
    formStartedAt.current = Date.now();
  }, []);
  const [errors, setErrors] = useState<ServiciosFieldErrors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "" });

  const readValues = (form: HTMLFormElement): ServiciosContactValues => {
    const fd = new FormData(form);
    return {
      nombre: String(fd.get("nombre") ?? ""),
      correo: String(fd.get("correo") ?? ""),
      empresa: String(fd.get("empresa") ?? ""),
      intent,
      detalle: String(fd.get("detalle") ?? ""),
      consent: fd.get("consent") === "on",
      gotcha: String(fd.get("_gotcha") ?? ""),
    };
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status.kind === "sending") return;
    const form = e.currentTarget;
    const values = readValues(form);
    const nextErrors = validateServiciosContact(values, copy.errors, intents);
    setErrors(nextErrors);
    const firstInvalid = FIELD_ORDER.find((k) => nextErrors[k]);
    if (firstInvalid) {
      setStatus({ kind: "error", text: copy.statusInvalid });
      document.getElementById(ids[firstInvalid])?.focus();
      return;
    }
    setStatus({ kind: "sending", text: copy.statusSending });    try {
      const res = await fetch(CONTACT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          buildServiciosPayload(values, source, undefined, formStartedAt.current, locale)
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      // Conversión (form_submit success) solo tras OK del worker (ya lo era).
      track("form_submit", { status: "success" });
      // generate_lead (TL 13-oct): solo HTTP 200, sin PII; form_id = source ("servicios" / "web-<rubro>").
      trackFormLead(res.status, { formId: source, topic: values.intent });
      form.reset();
      onIntentChange("");
      setStatus({
        kind: "ok",
        text: locale === "en" ? CONTACT_SUCCESS_MESSAGE_EN : CONTACT_SUCCESS_MESSAGE,
      });
    } catch {
      track("form_submit", { status: "error" });
      setStatus({
        kind: "error",
        text: copy.statusError(CONTACT_EMAIL),      });
    }
  };

  const errorId = (k: keyof ServiciosFieldErrors) => `${ids[k]}-error`;
  const fieldProps = (k: "nombre" | "correo" | "detalle") => ({
    id: ids[k],
    name: k,
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? errorId(k) : undefined,
  });
  /** El error de la línea se oculta en cuanto hay opción (elegida a mano o por tarjeta). */
  const intentError = intent ? undefined : errors.intent;
  const labelClass = "block text-sm font-medium text-foreground";
  const errorClass = "mt-1 text-sm font-medium text-destructive";
  const controlClass = "mt-1.5 h-11 bg-background";

  return (
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={handleSubmit}
      aria-describedby={`${uid}-required-note`}
      data-source={source}
      data-endpoint={CONTACT_ENDPOINT}
      className="space-y-5"
    >
      <input type="hidden" name="source" value={source} />
      <p id={`${uid}-required-note`} className="text-sm text-muted-foreground">
        {copy.requiredNote}
      </p>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={ids.nombre} className={labelClass}>
            {copy.name}
          </label>
          <Input {...fieldProps("nombre")} autoComplete="name" required className={controlClass} />
          {errors.nombre && (
            <p id={errorId("nombre")} className={errorClass}>
              {errors.nombre}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={ids.correo} className={labelClass}>
            {copy.email}
          </label>
          <Input
            {...fieldProps("correo")}
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            className={controlClass}
          />
          {errors.correo && (
            <p id={errorId("correo")} className={errorClass}>
              {errors.correo}
            </p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor={ids.empresa} className={labelClass}>
          {copy.company} <span className="font-normal text-muted-foreground">{copy.optional}</span>        </label>
        <Input id={ids.empresa} name="empresa" autoComplete="organization" className={controlClass} />
      </div>

      <fieldset
        id={ids.intent}
        tabIndex={-1}
        role="radiogroup"
        aria-required="true"
        aria-invalid={intentError ? true : undefined}
        aria-describedby={intentError ? errorId("intent") : undefined}
        className="min-w-0 space-y-2 rounded-md focus:outline-2 focus:outline-offset-2 focus:outline-primary"
      >
        <legend className={labelClass}>{copy.intentLegend}</legend>        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {intents.map((opt) => {
            const selected = intent === opt;
            return (
              <label
                key={opt}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center rounded-md border px-4 py-3 text-left text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary",
                  selected
                    ? "border-transparent bg-brand-gradient text-white"
                    : "border-border bg-background text-foreground"
                )}
              >
                <input
                  type="radio"
                  name="intent"
                  value={opt}
                  checked={selected}
                  required
                  onChange={() => onIntentChange(opt)}
                  className="sr-only"
                />
                {intentLabels?.[opt] ?? copy.intentLabels[opt] ?? opt}
              </label>
            );
          })}
        </div>
        {intentError && (
          <p id={errorId("intent")} className={errorClass}>
            {intentError}
          </p>
        )}
      </fieldset>

      <div>
        <label htmlFor={ids.detalle} className={labelClass}>
          {copy.detail}
        </label>
        <p id={`${ids.detalle}-hint`} className="mt-1 text-sm text-muted-foreground">
          {detailHint ?? copy.detailHint}
        </p>
        <Textarea
          {...fieldProps("detalle")}
          aria-describedby={cn(`${ids.detalle}-hint`, errors.detalle && errorId("detalle"))}
          rows={5}
          required
          minLength={10}
          className="mt-1.5 min-h-32 bg-background"
        />
        {errors.detalle && (
          <p id={errorId("detalle")} className={errorClass}>
            {errors.detalle}
          </p>
        )}
      </div>

      {/*
        Honeypot: fuera de pantalla (no display:none, para que viaje en el body), fuera del árbol de
        accesibilidad y del orden de tabulación. Invisible para personas, visible para bots.
      */}
      <div
        aria-hidden="true"
        data-honeypot
        style={{ position: "absolute", left: "-10000px", top: "auto", width: "1px", height: "1px", overflow: "hidden" }}
      >
        <label htmlFor={ids.gotcha}>{copy.honeypot}</label>
        <input id={ids.gotcha} name="_gotcha" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div>
        <div className="flex items-start gap-3">
          <input
            id={ids.consent}
            name="consent"
            type="checkbox"
            required
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? errorId("consent") : undefined}
            className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-input accent-[color:var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <label htmlFor={ids.consent} className="text-sm leading-snug text-foreground">
            {copy.consent}
          </label>
        </div>
        {errors.consent && (
          <p id={errorId("consent")} className={errorClass}>
            {errors.consent}
          </p>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={status.kind === "sending"}
        className={cn(ctaClassName, "w-full px-8 sm:w-auto")}
      >
        {status.kind === "sending" ? copy.sending : copy.submit}
      </Button>

      <PrivacyNotice locale={locale} />
      <p
        role="status"
        aria-live="polite"
        className={cn(
          "min-h-6 text-sm font-medium",
          status.kind === "ok" && "text-foreground",
          status.kind === "error" && "text-destructive"
        )}
      >
        {status.text || announcement || ""}
      </p>
    </form>
  );
}
