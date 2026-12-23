import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Experience } from "@/components/organisms/Experience";
import { LanguageProvider } from "@/lib/LanguageContext";

const SURA_ACHIEVEMENT = "Onboarding de asesores de la plataforma RIA para EE.UU. (release v1)";
const SURA_IMPACT = "Onboarding de clientes de 15+ a 7–11 min, en 4 pasos · design system regional";
const SURA_POSITION = "UX Lead · Asociado Estrategia Digital";

function renderExperience() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <Experience />
      </LanguageProvider>
    </MemoryRouter>
  );
}

async function openSura(user: ReturnType<typeof userEvent.setup>) {
  const toggle = screen.getAllByRole("button").find((btn) =>
    (btn.getAttribute("aria-label") ?? btn.textContent ?? "").includes("SURA Investments")
  );
  expect(toggle).toBeTruthy();
  if (toggle?.getAttribute("aria-expanded") !== "true") {
    await user.click(toggle!);
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Experience · logros y Ver detalle", () => {
  it("en el apex muestra los logros y el bloque Ver detalle", async () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "");
    const user = userEvent.setup();
    renderExperience();
    await openSura(user);

    expect(screen.getByText(SURA_IMPACT)).toBeInTheDocument();
    expect(screen.getByText((_, node) => node?.textContent === `· ${SURA_ACHIEVEMENT}`)).toBeInTheDocument();
    expect(screen.getByText(/Ver detalle/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: SURA_POSITION })).toBeInTheDocument();
  });

  it("en ro conserva el layout compacto de la ficha, sin exigir logros ni Ver detalle", async () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    const user = userEvent.setup();
    renderExperience();
    await openSura(user);

    expect(screen.getByText(SURA_IMPACT)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: SURA_POSITION })).not.toBeInTheDocument();
    expect(screen.queryByText(/Ver detalle/)).not.toBeInTheDocument();
    expect(screen.queryByText((_, node) => node?.textContent === `· ${SURA_ACHIEVEMENT}`)).not.toBeInTheDocument();
  });
});
