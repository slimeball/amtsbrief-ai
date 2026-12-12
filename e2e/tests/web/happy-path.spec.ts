import { ApiErrorCode } from "@amtsbrief/shared";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  API_URL,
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
 *
 * All steps share ONE browser context/page (created in beforeAll): in the web app's mock mode the mock DB
 * lives in browser localStorage, which a fresh per-test context would lose; with the real API the session
 * cookie is shared the same way.
 */
test.describe.serial("happy path (F1, F2, F5, F6, F7, F9)", () => {
  test.fixme(!APP_READY, NOT_READY_REASON);
  test.fixme(!SAMPLE_LETTER_EXISTS, SAMPLE_MISSING_REASON);

  const user = freshUser();
  let detailUrl = "";
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("AC1.1/AC1.2 register and land on the letter list (empty state with upload CTA, AC6.2)", async () => {
    await page.goto(routes.register);
    await page.getByLabel(/email/i).fill(user.email);
    await page.getByLabel(/password/i).fill(user.password);
    await page.getByRole("button", { name: /sign up|register|create account/i }).click();
    await expect(page).toHaveURL(new RegExp(routes.list));
    await expect(page.getByRole("link", { name: /upload/i })).toBeVisible();
    await expectNoSeriousA11yViolations(page, "letter list (empty)");
  });

  test("login works with the new credentials", async () => {
    // The shared context is still signed in after register, and /login redirects signed-in users to /letters.
    await page.getByRole("button", { name: /sign out|log out|abmelden|退出登录/i }).click();
    await expect(page).toHaveURL(new RegExp(routes.login));
    await page.goto(routes.login);
    await page.getByLabel(/email/i).fill(user.email);
    await page.getByLabel(/password/i).fill(user.password);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(page).toHaveURL(new RegExp(routes.list));
  });

  test("AC2.x upload the fabricated letter and wait for status READY (AC2.4, NFR < 60 s)", async () => {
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

  test("AC4.3/AC6.1/AC7.x detail shows deadline, amount, sourceQuote, urgency and disclaimer", async () => {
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

  test("AC5.1/AC5.2 switch explanation language (en -> zh -> de_simple), then back instantly", async () => {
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

  test("AC8.3 keyboard-only: the delete control is reachable and focus is visible", async () => {
    await page.goto(detailUrl);
    const del = page.getByRole("button", { name: /delete/i });
    await del.focus();
    await expect(del).toBeFocused();
  });

  test("AC9.1/AC9.2 delete the letter -> gone from the list, UI shows not-found state, API returns 404", async () => {
    await page.goto(detailUrl);
    await page.getByRole("button", { name: /delete/i }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /delete|confirm/i })
      .click();
    await expect(page).toHaveURL(new RegExp(routes.list));
    await expect(page.getByTestId(testIds.letterRow)).toHaveCount(0);
    // The page itself still answers 200 (client-rendered); the UI must show a deleted/not-found state
    // and the API must answer 404 LETTER_NOT_FOUND.
    await page.goto(detailUrl);
    await expect(page.getByRole("main")).toContainText(/not found|deleted|no longer/i);
    const letterId = new URL(detailUrl).pathname.split("/").pop()!;
    if (process.env.E2E_WEB_MOCK !== "1") {
      const api = await page.request.get(`${API_URL}/letters/${letterId}`);
      expect(api.status()).toBe(404);
      expect((await api.json()).error.code).toBe(ApiErrorCode.enum.LETTER_NOT_FOUND);
    } else {
      test.info().annotations.push({
        type: "note",
        description: "API 404 check skipped: web mock mode keeps letters in localStorage.",
      });
    }
  });
});
