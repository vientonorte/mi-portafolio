import { useEffect, useId, useState } from "react";
import { Button } from "../ui/button";
import {
  PAY_COPY_PLACEHOLDER,
  canShowPayCheckoutButton,
  startPayCheckout,
} from "../../lib/pay-checkout";

type PayUiState = "hidden" | "ready" | "submitting" | "error";

/**
 * Botón de pago del MVP: solo admin.
 * Visible únicamente si GET /api/pay/config responde enabled=true
 * y hay sesión admin. Sin sesión no se muestra, tampoco con el flag en test.
 * El checkout público queda para su propia tarjeta.
 * Estado inicial oculto (fail-closed): sin parpadeo ni hueco de layout.
 * El copy es placeholder hasta el OK de Rö en 52Y9pYi0.
 */
export function PayCheckoutButton() {
  const errorId = useId();
  const [state, setState] = useState<PayUiState>("hidden");

  useEffect(() => {
    let cancelled = false;
    canShowPayCheckoutButton().then((show) => {
      if (!cancelled && show) setState("ready");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "hidden") return null;

  const busy = state === "submitting";

  async function onPay() {
    if (busy) return;
    setState("submitting");
    const result = await startPayCheckout();
    if (result.ok) {
      window.location.assign(result.initPoint);
      return;
    }
    setState("error");
  }

  return (
    <div className="flex w-full flex-col gap-2" data-pay-checkout="">
      <Button
        type="button"
        size="lg"
        className="min-h-11 w-full focus-visible:ring-[3px]"
        disabled={busy}
        aria-busy={busy || undefined}
        aria-describedby={state === "error" ? errorId : undefined}
        onClick={() => {
          void onPay();
        }}
      >
        {PAY_COPY_PLACEHOLDER}
      </Button>
      {state === "error" ? (
        <p id={errorId} role="alert" className="text-sm text-foreground">
          {PAY_COPY_PLACEHOLDER}
        </p>
      ) : null}
    </div>
  );
}
