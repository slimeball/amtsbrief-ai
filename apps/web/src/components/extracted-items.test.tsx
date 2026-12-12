import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { SAMPLE_ANALYSIS, SAMPLE_OCR_TEXT } from "@/mocks/fixtures";
import { AXE_OPTIONS, renderWithProviders } from "@/test/render";
import { AmountItem, DeadlineItem } from "./extracted-items";

const deadline = SAMPLE_ANALYSIS.deadlines[0]!;
const amount = SAMPLE_ANALYSIS.amounts[0]!;

describe("DeadlineItem / AmountItem (AC4.3)", () => {
  it("fixture quotes are verbatim substrings of the OCR text", () => {
    expect(SAMPLE_OCR_TEXT).toContain(deadline.sourceQuote);
    expect(SAMPLE_OCR_TEXT).toContain(amount.sourceQuote);
  });

  it("is keyboard focusable and describes itself with the source quote", async () => {
    renderWithProviders(
      <ul>
        <DeadlineItem deadline={deadline} />
      </ul>,
    );
    const item = screen.getByTestId("deadline-item");
    await userEvent.tab();
    expect(item).toHaveFocus();
    expect(item).toHaveAccessibleDescription(expect.stringContaining(deadline.sourceQuote));
    expect(screen.getByTestId("source-quote")).toHaveAttribute("lang", "de");
  });

  it("formats money from integer cents", () => {
    renderWithProviders(
      <ul>
        <AmountItem amount={amount} />
      </ul>,
      { locale: "de" },
    );
    expect(screen.getByTestId("amount-item")).toHaveTextContent(/1\.234,56\s€/);
  });

  it("has no axe violations", async () => {
    const { container } = renderWithProviders(
      <ul>
        <DeadlineItem deadline={deadline} />
        <AmountItem amount={amount} />
      </ul>,
    );
    expect(await axe(container, AXE_OPTIONS)).toHaveNoViolations();
  });
});
