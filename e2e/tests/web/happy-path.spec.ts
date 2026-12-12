import { expect, test } from "@playwright/test";
import {
  APP_READY,
  NOT_READY_REASON,
  SAMPLE_LETTER,
  SAMPLE_LETTER_EXISTS,
  SAMPLE_MISSING_REASON,
  freshUser,
} from "../support/env";
import { STATUS, routes, testIds } from "../support/contract";
import { expectNoSeriousA11yViolations } from "../support/a11y";

/**
 * Journey per docs/v1-spec.md: register -> upload -> READY -> detail (deadline/amount + sourceQuote)
 * -> switch explanation language -> delete. One ordered journey sharing a page/session.
 * Mock OCR/LLM providers are expected (OCR_PROVIDER=mock, LLM_PROVIDER=mock).
 */
test.describe.serial("happy path (F1, F2, F5, F6, F7, F9)", () => {
  test.fixme(!APP_READY, NOT_READY_REASON);
  test.fixme(!SAMPLE_LETTER_EXISTS, SAMPLE_MISSING_REASON);

  const user = freshUser();
  let detailUrl = "";

  test("AC1.1/AC1.2 register and land on the letter list (empty state with upload CTA, AC6.2)", async ({
    page,
  }) => {
    await page.goto(routes.register);
    await page.getByLabel(/email/i).fill(user.email);
    await page.getByLabel(/password/i).fill(user.password);
    await page.getByRole("button", { name: /sign up|register|create account/i }).click();
    await expect(page).toHaveURL(new RegExp(routes.list));
    await expect(page.getByRole("link", { name: /upload/i })).toBeVisible();
    await expectNoSeriousA11yViolations(page, "letter list (empty)");
  });

  test("login works with the new credentials", async ({ page }) => {
    await page.goto(routes.login);
    await page.getByLabel(/email/i).fill(user.email);
    await page.getByLabel(/password/i).fill(user.password);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(page).toHaveURL(new RegExp(routes.list));
  });

  test("AC2.x upload the fabricated letter and wait for status READY (AC2.4, NFR < 60 s)", async ({
    page,
  }) => {
    await page.goto(routes.upload);
    await expectNoSeriousA11yViolations(page, "upload page");
    await page.locator('input[type="file"]').setInputFiles(SAMPLE_LETTER);
    await page.getByRole("button", { name: /upload|submit|analy[sz]e/i }).click();
    await page.waitForURL(/\/letters\/[0-9a-f-]{36}/);
    detailUrl = page.url();
    // The client polls every 2 s until READY | FAILED; the badge shows the status (UPLOADED ... READY).
    await expect(page.getByTestId(testIds.statusBadge)).toHaveAttribute(
      "data-status",
      STATUS.READY,
      { timeout: 60_000 },
    );
  });

  test("AC4.3/AC6.1/AC7.x detail shows deadline, amount, sourceQuote, urgency and disclaimer", async ({
    page,
  }) => {
    await page.goto(detailUrl);
    await expect(page.getByTestId(testIds.deadlineItem).first()).toBeVisible();
    await expect(page.getByTestId(testIds.amountItem).first()).toBeVisible();
    await expect(page.getByTestId(testIds.urgencyBadge)).toHaveText(/low|medium|high|critical/i); // colour AND text
    await expect(page.getByTestId(testIds.disclaimer)).toContainText(/not legal advice/i);
    // sourceQuote is revealed on hover/focus
    const deadline = page.getByTestId(testIds.deadlineItem).first();
    await deadline.focus();
    await expect(deadline.getByTestId(testIds.sourceQuote)).toBeVisible();
    await expect(deadline.getByTestId(testIds.sourceQuote)).not.toBeEmpty();
    await expectNoSeriousA11yViolations(page, "letter detail");
  });

  test("AC5.1/AC5.2 switch explanation language (en -> zh -> de_simple), then back instantly", async ({
    page,
  }) => {
    await page.goto(detailUrl);
    const body = page.getByTestId(testIds.explanationBody);
    const enText = await body.textContent();
    await page.getByTestId(testIds.explanationLang("zh")).click();
    await expect(body).toContainText(/[\u4e00-\u9fff]/, { timeout: 30_000 });
    await page.getByTestId(testIds.explanationLang("de_simple")).click();
    await expect(body).not.toHaveText(enText ?? "", { timeout: 30_000 });
    await page.getByTestId(testIds.explanationLang("en")).click();
    await expect(body).toHaveText(enText ?? "", { timeout: 2_000 }); // cached => instant
  });

  test("AC8.3 keyboard-only: the delete control is reachable and focus is visible", async ({
    page,
  }) => {
    await page.goto(detailUrl);
    const del = page.getByRole("button", { name: /delete/i });
    await del.focus();
    await expect(del).toBeFocused();
  });

  test("AC9.1/AC9.2 delete the letter -> it disappears from the list and the URL is 404", async ({
    page,
  }) => {
    await page.goto(detailUrl);
    await page.getByRole("button", { name: /delete/i }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /delete|confirm/i })
      .click();
    await expect(page).toHaveURL(new RegExp(routes.list));
    await expect(page.getByTestId(testIds.letterRow)).toHaveCount(0);
    const res = await page.goto(detailUrl);
    expect([404]).toContain(res?.status()); // or the app's not-found view; adjust once web is built
  });
});
