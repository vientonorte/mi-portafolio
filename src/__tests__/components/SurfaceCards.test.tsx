import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SurfaceCards } from "@/components/admin/SurfaceCards";
import { CONTACT_URL } from "@/lib/admin-surfaces";

describe("SurfaceCards", () => {
  it("shows the contact card, opens a new tab (no iframe), and has no finanzas card", () => {
    const { container } = render(
      <SurfaceCards contact={{ ok: true, evidence: "ok" }} />
    );

    const contact = screen.getByRole("link", { name: /contact\.vientonorte\.io/i });
    expect(contact).toHaveAttribute("href", CONTACT_URL);
    expect(contact).toHaveAttribute("href", "https://contact.vientonorte.io/api/health");
    expect(contact).toHaveAttribute("target", "_blank");
    expect(contact).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.queryByRole("link", { name: /finanzas/i })).toBeNull();
    expect(container.innerHTML).not.toContain("finanzas.vientonorte.io");
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("shows NO DATO when contact health is unknown", () => {
    render(<SurfaceCards contact={{ ok: null, evidence: "NO DATO" }} />);
    expect(screen.getByText("NO DATO")).toBeInTheDocument();
  });
});
