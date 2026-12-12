import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { AXE_OPTIONS, renderWithProviders } from "@/test/render";
import { StatusProgress } from "./status-progress";

describe("StatusProgress", () => {
  it("announces status changes in a polite live region and marks the current step", () => {
    const { rerender } = renderWithProviders(<StatusProgress status="OCR_PROCESSING" />);
    const live = screen.getByRole("status");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveTextContent("Status: Reading text");
    expect(screen.getByText("Reading text", { selector: "li" })).toHaveAttribute(
      "aria-current",
      "step",
    );

    rerender(<StatusProgress status="READY" />);
    expect(screen.getByRole("status")).toHaveTextContent("Status: Ready");
  });

  it("has no axe violations", async () => {
    const { container } = renderWithProviders(<StatusProgress status="ANALYZING" />);
    expect(await axe(container, AXE_OPTIONS)).toHaveNoViolations();
  });
});
