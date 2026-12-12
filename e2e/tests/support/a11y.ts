import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * AC8.2: axe-core must report 0 serious/critical violations on every page.
 * Minor/moderate findings are logged as annotations in the failure message only when something fails.
 */
export async function expectNoSeriousA11yViolations(
  page: Page,
  label: string,
  opts: { exclude?: string[] } = {},
) {
  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  for (const selector of opts.exclude ?? []) builder = builder.exclude(selector);
  const { violations } = await builder.analyze();
  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const summary = blocking.map(
    (v) =>
      `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} node(s), e.g. ${v.nodes[0]?.target.join(" ")})`,
  );
  expect(blocking, `axe violations on "${label}":\n${summary.join("\n")}`).toEqual([]);
}
