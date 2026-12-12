import { expect, test } from "@playwright/test";
import { APP_READY, BASE_URL, NOT_READY_REASON, freshUser } from "../support/env";
import { routes } from "../support/contract";
import { expectNoSeriousA11yViolations } from "../support/a11y";

test.describe("accessibility and i18n (F8)", () => {
  test.fixme(!APP_READY, NOT_READY_REASON);

  for (const [name, path] of [
    ["login", routes.login],
    ["register", routes.register],
  ] as const) {
    test(`AC8.2 axe: 0 serious/critical violations on ${name} (en, de, zh)`, async ({ page }) => {
      for (const locale of ["en", "de", "zh"]) {
        await page.context().addCookies([{ name: "NEXT_LOCALE", value: locale, url: BASE_URL }]);
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("lang", new RegExp(`^${locale}`));
        await expectNoSeriousA11yViolations(page, `${name} [${locale}]`);
      }
    });
  }

  test("AC8.3 login form is operable by keyboard only", async ({ page }) => {
    await page.goto(routes.login);
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toBeVisible();
    await page.getByLabel(/email/i).focus();
    await page.keyboard.type(freshUser().email);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel(/password/i)).toBeFocused();
  });

  test("AC8.1 UI language follows the locale (de heading differs from en)", async ({ page }) => {
    await page.goto(routes.login);
    const en = await page.getByRole("heading", { level: 1 }).textContent();
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "de", url: BASE_URL }]);
    await page.reload();
    expect(await page.getByRole("heading", { level: 1 }).textContent()).not.toBe(en);
  });
});
