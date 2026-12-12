import type { LetterAnalysis } from "@amtsbrief/shared";
import { describe, expect, it } from "vitest";
import { applyUrgencyRules, todayInGermany } from "./urgency.js";

const TODAY = "2026-12-13";
const dl = (date: string) => ({ date, description: "x", isLegalDeadline: true, sourceQuote: "x" });
const make = (
  urgency: LetterAnalysis["urgency"],
  dates: string[],
  category: LetterAnalysis["sender"]["category"] = "TAX",
) => ({ urgency, deadlines: dates.map(dl), sender: { name: "Amt", category } });

describe("applyUrgencyRules (AC4.5)", () => {
  it("keeps the LLM urgency when no rule applies", () => {
    expect(applyUrgencyRules(make("MEDIUM", ["2027-02-01"]), TODAY)).toEqual({
      urgency: "MEDIUM",
      nextDeadline: "2027-02-01",
      raised: false,
    });
  });

  it("raises to HIGH when a deadline is within 7 days (inclusive)", () => {
    expect(applyUrgencyRules(make("LOW", ["2026-12-20"]), TODAY).urgency).toBe("HIGH");
    expect(applyUrgencyRules(make("LOW", ["2026-12-21"]), TODAY).urgency).toBe("LOW");
  });

  it("treats a deadline today as upcoming, not past", () => {
    expect(applyUrgencyRules(make("LOW", [TODAY]), TODAY)).toMatchObject({
      urgency: "HIGH",
      nextDeadline: TODAY,
    });
  });

  it.each(["ENFORCEMENT", "RESIDENCE"] as const)(
    "raises %s letters with any deadline to HIGH",
    (cat) => {
      expect(applyUrgencyRules(make("LOW", ["2027-06-01"], cat), TODAY).urgency).toBe("HIGH");
      expect(applyUrgencyRules(make("LOW", [], cat), TODAY).urgency).toBe("LOW");
    },
  );

  it("sets CRITICAL for a past deadline and reports it when nothing is upcoming", () => {
    expect(applyUrgencyRules(make("LOW", ["2026-12-01", "2026-11-01"]), TODAY)).toEqual({
      urgency: "CRITICAL",
      nextDeadline: "2026-12-01",
      raised: true,
    });
  });

  it("never lowers the model's urgency and picks the nearest upcoming deadline", () => {
    expect(applyUrgencyRules(make("CRITICAL", ["2027-03-01", "2027-01-15"]), TODAY)).toEqual({
      urgency: "CRITICAL",
      nextDeadline: "2027-01-15",
      raised: false,
    });
  });

  it("uses the German calendar day", () => {
    expect(todayInGermany(new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-14");
  });
});
