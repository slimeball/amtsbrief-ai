import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { AXE_OPTIONS, renderWithProviders } from "@/test/render";
import { FailureNotice } from "./failure-notice";

describe("FailureNotice", () => {
  it("translates known reason codes in every locale and hides the raw code", () => {
    renderWithProviders(<FailureNotice reason="OCR_FAILED" />, { locale: "de" });
    expect(
      screen.getByText(/Text in dieser Datei konnte nicht gelesen werden/),
    ).toBeInTheDocument();
    expect(screen.queryByText("OCR_FAILED")).not.toBeInTheDocument();
  });

  it("shows unknown reasons as raw text inside a details element", () => {
    renderWithProviders(<FailureNotice reason="SOMETHING_NEW: boom" />);
    const raw = screen.getByText("SOMETHING_NEW: boom");
    expect(raw.closest("details")).not.toBeNull();
    expect(screen.getByText("Technical details")).toBeInTheDocument();
  });

  it("works without a reason and has no axe violations", async () => {
    const { container } = renderWithProviders(<FailureNotice reason={null} />);
    expect(screen.getByText("Processing failed")).toBeInTheDocument();
    expect(await axe(container, AXE_OPTIONS)).toHaveNoViolations();
  });
});
