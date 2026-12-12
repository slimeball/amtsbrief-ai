import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { AXE_OPTIONS, renderWithProviders } from "@/test/render";
import { StatusBadge } from "./status-badge";
import { UrgencyBadge } from "./urgency-badge";

describe("UrgencyBadge", () => {
  it.each([
    ["LOW", "Urgency: Low"],
    ["MEDIUM", "Urgency: Medium"],
    ["HIGH", "Urgency: High"],
    ["CRITICAL", "Urgency: Critical"],
  ] as const)("conveys %s with text, not colour alone", (urgency, text) => {
    renderWithProviders(<UrgencyBadge urgency={urgency} />);
    expect(screen.getByTestId("urgency-badge")).toHaveTextContent(text);
  });

  it("is translated", () => {
    renderWithProviders(<UrgencyBadge urgency="CRITICAL" />, { locale: "de" });
    expect(screen.getByTestId("urgency-badge")).toHaveTextContent("Dringlichkeit: Kritisch");
  });

  it("has no axe violations", async () => {
    const { container } = renderWithProviders(<UrgencyBadge urgency="HIGH" />);
    expect(await axe(container, AXE_OPTIONS)).toHaveNoViolations();
  });
});

describe("StatusBadge", () => {
  it("exposes the raw status for tests and the translated label for people", () => {
    renderWithProviders(<StatusBadge status="OCR_PROCESSING" />, { locale: "zh" });
    const badge = screen.getByTestId("status-badge");
    expect(badge).toHaveAttribute("data-status", "OCR_PROCESSING");
    expect(badge).toHaveTextContent("识别文字中");
  });
});
