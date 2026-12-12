# e2e (Playwright)

End-to-end and API black-box tests. Strategy and selector contract: [docs/testing.md](../docs/testing.md).

## Environment

| Variable          | Default                             | Meaning                                                                                            |
| ----------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| E2E_BASE_URL      | http://localhost:3000               | Web origin.                                                                                        |
| E2E_API_URL       | http://localhost:4000/api/v1        | API base directly, including /api/v1. Do not point it at the web origin.                           |
| E2E_APP_READY     | unset                               | 1 un-skips specs that need the running apps.                                                       |
| E2E_WEB_MOCK      | unset                               | 1 when the web app runs in mock mode (data in browser localStorage); skips the API-side 404 check. |
| E2E_SAMPLE_LETTER | samples/finanzamt-fabricated-01.pdf | Fabricated letter used by the upload tests.                                                        |

The web proxy only forwards /api/v1/**, so GET /health (served at the API root) must hit the API directly.
The specs derive that URL from the origin of E2E_API_URL (API_ORIGIN), e.g. http://localhost:4000/health.

    E2E_APP_READY=1 pnpm --filter @amtsbrief/e2e test                 # API specs against :4000
    E2E_APP_READY=1 E2E_WEB_MOCK=1 pnpm --filter @amtsbrief/e2e test  # web specs against a mock-mode web app
