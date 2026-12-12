import { expect, test } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./support/a11y";

// Runs without the app: proves Playwright + axe are wired correctly so a green a11y suite means something.
test.describe("a11y harness", () => {
  test("passes an accessible page", async ({ page }) => {
    await page.setContent(
      '<!doctype html><html lang="en"><head><title>ok</title></head><body><main><h1>Hello</h1><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="decorative pixel"></main></body></html>',
    );
    await expectNoSeriousA11yViolations(page, "good fixture");
  });

  test("fails an inaccessible page (img without alt)", async ({ page }) => {
    await page.setContent(
      '<!doctype html><html lang="en"><head><title>bad</title></head><body><main><h1>Hello</h1><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></main></body></html>',
    );
    await expect(expectNoSeriousA11yViolations(page, "bad fixture")).rejects.toThrow(/image-alt/);
  });
});
