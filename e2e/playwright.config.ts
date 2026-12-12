import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";

/**
 * Playwright project for AmtsBrief AI.
 *
 * Env:
 *   E2E_BASE_URL       web origin            (default http://localhost:3000)
 *   E2E_API_URL        API base incl. /api/v1 (default http://localhost:4000/api/v1)
 *   E2E_APP_READY      "1" un-skips specs that need the real web + api (see tests/support/env.ts)
 *   E2E_WEB_COMMAND    optional: command Playwright starts as webServer for the web app
 *   E2E_API_COMMAND    optional: command Playwright starts as webServer for the api
 *
 * The webServer entries are optional: without the env vars Playwright assumes the stack is already
 * running (docker compose --profile app up, or the CI job).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const apiURL = process.env.E2E_API_URL ?? "http://localhost:4000/api/v1";
const root = new URL("..", import.meta.url).pathname;

type WebServer =
  NonNullable<PlaywrightTestConfig["webServer"]> extends infer T
    ? Extract<T, unknown[]>[number]
    : never;
const webServer: WebServer[] = [];
if (process.env.E2E_API_COMMAND) {
  webServer.push({
    command: process.env.E2E_API_COMMAND,
    cwd: root,
    url: new URL("/health", apiURL).href, // /health is at the root, outside /api/v1
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  });
}
if (process.env.E2E_WEB_COMMAND) {
  webServer.push({
    command: process.env.E2E_WEB_COMMAND,
    cwd: root,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  });
}

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000, // spec NFR: upload -> READY p95 < 60 s; polling waits use their own timeout
  expect: { timeout: 10_000 },
  fullyParallel: false, // happy path is one ordered journey; API specs create unique users so they could be parallel later
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }], ["list"]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off", // letters contain personal data in real life; keep artifacts minimal
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  ...(webServer.length ? { webServer } : {}),
});
