# Testing & CI

Owner: brief-qa. Source of truth for behaviour: [`v1-spec.md`](v1-spec.md), [`api.md`](api.md), [`data-model.md`](data-model.md).

## 1. Strategy

| Level             | Tool                                                 | Scope                                                                                                       | Runs in                                                                     |
| ----------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Unit              | Vitest                                               | Pure logic: PII masker, urgency rules, schema validation, services with mocked ports, UI components         | `quality` CI job (`pnpm -r --if-present test`)                              |
| Integration (api) | Vitest + Testcontainers or the CI service containers | Prisma repositories, upload → storage, BullMQ queues with mock providers, delete removes the storage object | `quality` job (needs Postgres/Redis/MinIO env, same vars as `.env.example`) |
| Contract          | Vitest in `packages/shared` + api                    | LLM output and API DTOs validate against the zod / JSON Schemas; fixtures include invalid outputs           | `quality`                                                                   |
| API black-box     | Playwright `request` (`e2e/tests/api`)               | HTTP contract of the running api: status codes, error codes, cookie flags, tenant isolation                 | `e2e` job                                                                   |
| E2E + a11y        | Playwright + @axe-core/playwright (`e2e/tests/web`)  | Happy path through the UI; axe on every page, in en/de/zh                                                   | `e2e` job                                                                   |

Principles

- **Providers are mocked in CI and e2e** (`OCR_PROVIDER=mock`, `LLM_PROVIDER=mock`). No test ever calls a real LLM or OCR service, so CI costs nothing and is deterministic.
- **Test data is fabricated.** Only fabricated or fully redacted letters live in `samples/`; test users use `@example.test` addresses. Never commit or log real letter content.
- **Assert behaviour, not implementation:** tests go through HTTP, the DOM or public service interfaces.
- **Quality gates** (spec §5): typecheck, lint, unit tests, ≥ 80 % line coverage in `packages/shared` and api services, Playwright smoke + axe with 0 serious/critical violations.
- **Skipped ≠ forgotten.** Specs that need the real apps are marked with `test.fixme` via `E2E_APP_READY` (see `4). CI prints a notice while apps are missing; flipping the flag is a one-line change.

## 2. Running things

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test      # all workspaces, tolerant of missing scripts
pnpm lint:root && pnpm format:check           # shared ESLint baseline + Prettier (brief-pm's config)
pnpm --filter @amtsbrief/samples test        # sample fixtures validate against the shared schema
docker compose up -d --wait postgres redis minio && docker compose up minio-init   # infra only (`pnpm infra:up`)
docker compose --profile app up --build       # full stack once both Dockerfiles exist
pnpm --filter @amtsbrief/e2e install:browsers # once
E2E_APP_READY=1 pnpm e2e                      # Playwright against a running stack
pnpm e2e:list                                 # list specs without running
```

Playwright env: `E2E_BASE_URL`, `E2E_API_URL` (including `/api/v1`), `E2E_APP_READY`, `E2E_SAMPLE_LETTER`, optional `E2E_API_COMMAND` / `E2E_WEB_COMMAND` (Playwright starts the servers itself).

## 3. Traceability: acceptance criteria → tests

Status: **live** = runs in CI now; **fixme** = written, waiting for the app (`E2E_APP_READY`); **planned** = to be written by the owning bot / brief-qa when the code lands (paths are the agreed locations).
Test file paths are relative to the repo root. Unit/integration tests live next to the code they test unless stated otherwise.

| AC           | Criterion (short)                                                                             | Unit / integration                                                                                                                                                      | API black-box (`e2e/tests/api`)                                    | E2E (`e2e/tests/web`)                                                                                                                              | Status                  |
| ------------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 1.1          | Register, min 10 chars, duplicate → 409                                                       | `apps/api/src/auth/auth.service.spec.ts` (argon2id hash, dup email) ; `packages/shared/test` (`RegisterRequest`)                                                        | `auth.spec.ts` "AC1.1 …" ×2                                        | `happy-path.spec.ts` register                                                                                                                      | fixme / planned         |
| 1.2          | httpOnly, Secure, SameSite=Lax cookie, 7 days                                                 | `apps/api/src/auth/session.spec.ts` (cookie options per env)                                                                                                            | `auth.spec.ts` "AC1.2 …" (Secure asserted on https only)           | –                                                                                                                                                  | fixme / planned         |
| 1.3          | `/letters*` 401 without session                                                               | `apps/api/src/auth/auth.guard.spec.ts`                                                                                                                                  | `auth.spec.ts` "AC1.3 …" (every route)                             | –                                                                                                                                                  | fixme / planned         |
| 1.4          | Other user's letter → 404                                                                     | `apps/api/src/letters/letters.service.int.spec.ts` (scoped by userId)                                                                                                   | `letters.spec.ts` "AC1.4 …" (read, file, explanation, delete)      | –                                                                                                                                                  | fixme / planned         |
| 2.1          | ≤ 10 MB, ≤ 5 pages, types; 415 / 413 / 422 `TOO_MANY_PAGES`                                   | `apps/api/src/letters/upload.pipe.spec.ts` (size, page count, type)                                                                                                     | `letters.spec.ts` "AC2.1 …" ×3 (incl. 6-page PDF → 422)            | –                                                                                                                                                  | fixme / planned         |
| 2.2          | MIME by magic bytes                                                                           | `apps/api/src/letters/mime-sniff.spec.ts`                                                                                                                               | `letters.spec.ts` "AC2.2 …"                                        | –                                                                                                                                                  | fixme / planned         |
| 2.3          | Storage key layout, never public                                                              | `apps/api/src/storage/storage.service.int.spec.ts` (key pattern, bucket private)                                                                                        | `letters.spec.ts` "AC2.3 …" (302 presigned, unsigned URL refused)  | –                                                                                                                                                  | fixme / planned         |
| 2.4          | Response < 1 s, status UPLOADED, async                                                        | `apps/api/src/letters/letters.service.int.spec.ts` (job enqueued, not processed inline)                                                                                 | `letters.spec.ts` "AC2.4 …"                                        | happy-path "upload … READY"                                                                                                                        | fixme / planned         |
| 3.1          | Tesseract `deu`, PDF 300 dpi                                                                  | `apps/api/src/ocr/tesseract.provider.spec.ts` (args; real binary only in an opt-in `OCR_PROVIDER=tesseract` job on a fabricated sample)                                 | –                                                                  | –                                                                                                                                                  | planned                 |
| 3.2          | OCR text + confidence stored; < 60 → `LOW_OCR_CONFIDENCE`                                     | `apps/api/src/ocr/ocr.processor.spec.ts`                                                                                                                                | –                                                                  | –                                                                                                                                                  | planned                 |
| 3.3          | 3 retries with backoff, then FAILED + `failureReason`                                         | `apps/api/src/queues/retry.int.spec.ts` (failing mock provider)                                                                                                         | –                                                                  | –                                                                                                                                                  | planned                 |
| 4.1          | LLM output validates; invalid → 1 repair retry → FAILED                                       | `apps/api/src/llm/analyze.service.spec.ts` (valid, invalid-then-valid, invalid-twice); `packages/shared/test/letter-analysis.test.ts` (live)                            | –                                                                  | –                                                                                                                                                  | live (schema) / planned |
| 4.2          | Extracted fields, cents as integers, enums                                                    | `packages/shared/test/letter-analysis.test.ts` (live); `samples/test/samples.test.ts` (live: fixtures match schema, quotes verbatim); analyse service test with fixture | `letters.spec.ts` "AC4.2/AC4.3 …"                                  | detail test                                                                                                                                        | live (schema) / fixme   |
| 4.3          | `sourceQuote` verbatim from OCR text, shown on hover/focus                                    | `apps/api/src/llm/quote-verifier.spec.ts` (quote not in OCR text → rejected); web component test for hover/focus                                                        | `letters.spec.ts` "AC4.2/AC4.3 …" (`ocrText` contains every quote) | happy-path "detail shows …"                                                                                                                        | fixme / planned         |
| 4.4          | PII masked before LLM (`[IBAN]`, `[TAX_ID]`, birth dates)                                     | `apps/api/src/pii/masker.spec.ts` (table-driven, fabricated values, negative cases) + a spy test that the provider receives masked text                                 | –                                                                  | –                                                                                                                                                  | planned                 |
| 4.5          | Urgency rules (≤ 7 d → ≥ HIGH; ENFORCEMENT/RESIDENCE with deadline → ≥ HIGH; past → CRITICAL) | `apps/api/src/urgency/urgency.spec.ts` (boundary days 6/7/8, past, fixed clock)                                                                                         | –                                                                  | –                                                                                                                                                  | planned                 |
| 5.1          | en / zh / de-simple, default = UI language                                                    | `apps/api/src/explain/explain.service.spec.ts`; `LetterExplanation` schema test                                                                                         | `letters.spec.ts` (extend: `GET …/explanations/:lang`)             | happy-path language switch                                                                                                                         | fixme / planned         |
| 5.2          | Switch generates + caches, no re-OCR                                                          | `apps/api/src/explain/explain.service.int.spec.ts` (second call hits cache, 202 while generating, provider called once)                                                 | –                                                                  | happy-path language switch (back to en < 2 s)                                                                                                      | fixme / planned         |
| 6.1          | List columns, sorting, urgency badge colour + text                                            | web component test (`LetterRow`: badge has text, not colour only); api test for ordering `nextDeadline asc nulls last, createdAt desc`                                  | –                                                                  | happy-path (list after upload)                                                                                                                     | planned                 |
| 6.2          | Empty / loading / error states                                                                | web component tests (MSW: empty, 500 → retry button)                                                                                                                    | –                                                                  | happy-path "register … empty state"                                                                                                                | fixme / planned         |
| 7.1          | Detail: original, collapsible OCR, summary, checklist, deadlines, amounts                     | web component tests with MSW fixtures                                                                                                                                   | –                                                                  | happy-path "detail shows …"                                                                                                                        | fixme / planned         |
| 7.2          | "Not legal advice" disclaimer                                                                 | web component test                                                                                                                                                      | –                                                                  | happy-path "detail shows …"                                                                                                                        | fixme / planned         |
| 8.1          | No hard-coded copy; en/de/zh                                                                  | lint/unit: message files have identical key sets (`apps/web/messages` test); no literal JSX text rule                                                                   | –                                                                  | `a11y-and-i18n.spec.ts` "AC8.1 …"                                                                                                                  | fixme / planned         |
| 8.2          | axe: 0 serious/critical on all pages                                                          | –                                                                                                                                                                       | –                                                                  | `a11y-and-i18n.spec.ts` + `expectNoSeriousA11yViolations` calls in happy path; **`harness.spec.ts` (live) proves the helper fails on a violation** | live (harness) / fixme  |
| 8.3          | Keyboard operable, visible focus, contrast ≥ 4.5                                              | – (contrast is covered by axe `color-contrast`)                                                                                                                         | –                                                                  | `a11y-and-i18n.spec.ts` keyboard test; happy-path keyboard step                                                                                    | fixme                   |
| 9.1          | DELETE removes file, OCR text, analyses, explanations; 204                                    | `apps/api/src/letters/delete.int.spec.ts` (row counts for Letter/Analysis/Explanation = 0)                                                                              | `letters.spec.ts` "AC9.1/AC9.2 …"                                  | happy-path delete                                                                                                                                  | fixme / planned         |
| 9.2          | Gone from list; storage object absent                                                         | `delete.int.spec.ts` (S3 `HeadObject` → NotFound)                                                                                                                       | `letters.spec.ts` "AC9.1/AC9.2 …"                                  | happy-path delete                                                                                                                                  | fixme / planned         |
| Retention §7 | FAILED letters purged after 30 days (owner: brief-api); non-FAILED letters kept until deleted | `apps/api/src/retention/purge.int.spec.ts` (fixed clock: FAILED 29 days kept, 31 days purged incl. storage object; READY letters never purged)                          | –                                                                  | –                                                                                                                                                  | planned                 |
| Health       | `GET /health` db/redis/storage                                                                | `apps/api/src/health/health.spec.ts`                                                                                                                                    | `auth.spec.ts` "GET /health …"                                     | –                                                                                                                                                  | fixme / planned         |

## 4. e2e conventions

- `E2E_APP_READY=1` un-skips every spec that needs the real stack; otherwise they are `test.fixme` with the reason printed. CI sets it automatically when `apps/api` and `apps/web` both have a `start` script.
- `harness.spec.ts` is the only spec that always runs; it guards the axe helper itself.
- `e2e/tests/support/contract.ts` holds routes and test ids; change them in one place.
- `E2E_API_URL` defaults to `http://localhost:4000/api/v1` (the API directly). Point the API specs at the API, not at the web origin: the web proxy only forwards `/api/v1/**`, so `/health` (served at the API root) is requested from the API origin, which is derived from `E2E_API_URL` (`API_ORIGIN` in `e2e/tests/support/env.ts`).
- Web happy-path specs share one browser context and sign out before the "login works" step, because `/login` redirects signed-in users to `/letters`. When the web app runs in mock mode (its data lives in browser `localStorage`), set `E2E_WEB_MOCK=1` so the API-side 404 check after delete is skipped; the UI assertions still run.
- The fabricated sample letter defaults to `samples/finanzamt-fabricated-01.pdf` (owner: brief-qa; override with `E2E_SAMPLE_LETTER`). Its ground truth is `samples/finanzamt-fabricated-01.expected.json`; see [`samples/README.md`](../samples/README.md) for how the mock OCR/LLM providers map files to fixtures.
- Status values, explanation languages and upload limits are imported from `@amtsbrief/shared` (`LetterStatus`, `ExplainLang`, `UPLOAD_LIMITS`) in `e2e/tests/support/contract.ts`; do not hard-code them in specs. State machine: `UPLOADED → OCR_PROCESSING → ANALYZING → READY | FAILED`. Processing is async without a job id; clients poll `GET /letters/:id` every 2 s.
- The pipeline spec records the statuses seen while polling and asserts only forward transitions ending in `READY`, and that the analysis matches the sample's expected sender, urgency, deadline dates and amounts.
- `/health` is served at the **root** (`GET /health`), outside `/api/v1`.
- The API must boot even when Redis/DB/storage are down; `/health` then answers 503 `{ status: "degraded", db, redis, storage }` with each value `"ok" | "down"` (smoke-tested by `apps/api/scripts/smoke.sh`).
- Error codes come from the shared `ApiErrorCode` enum. Unknown routes → 404 `NOT_FOUND`; a missing (or other user's) letter → 404 `LETTER_NOT_FOUND`. Covered by `e2e/tests/api/letters.spec.ts`.
- Explanation status table (docs/api.md), covered by `e2e/tests/api/letters.spec.ts` ("explanation status table"):

  | Letter status                               | Explanation cached?  | Response                |
  | ------------------------------------------- | -------------------- | ----------------------- |
  | `UPLOADED` / `OCR_PROCESSING` / `ANALYZING` | –                    | 202 `GENERATING`        |
  | `READY`                                     | yes                  | 200 `LetterExplanation` |
  | `READY`                                     | no (being generated) | 202 `GENERATING`        |
  | `FAILED`                                    | –                    | 409 `LETTER_NOT_READY`  |

  409 means "will never succeed, stop polling"; 202 means "poll again".

- Malformed list cursors must yield 400 `VALIDATION_ERROR`, never 500 (`letters.spec.ts`).
- Web happy-path specs share one browser context for the whole journey, because the web app's mock mode keeps its mock DB in `localStorage`.
- The happy-path upload step expects the status badge to expose the raw status as `data-status` (e.g. `data-status="READY"`), because the visible text is translated.
- Auth: JWT in the httpOnly cookie `ab_session`. Data is kept until the user deletes the letter; `FAILED` letters are auto-purged after 30 days (spec §7).

### Selector contract (requested from brief-web)

Role/label locators are preferred (English UI, default locale). These test ids are needed where no accessible name exists:
`status-badge` (with `data-status` = raw `LetterStatus`), `urgency-badge`, `letter-row`, `deadline-item`, `amount-item`, `source-quote` (inside deadline/amount item, visible on hover/focus), `disclaimer`, `explanation-body`, `explanation-lang-{en|zh|de_simple}`.
Routes assumed: `/register`, `/login`, `/letters`, `/letters/new`, `/letters/:id`. Language cookie assumed `NEXT_LOCALE` (next-intl default). The upload page needs an `<input type="file">` (may be visually hidden but present).

## 5. CI

`.github/workflows/ci.yml` (Node 22, pnpm from the `packageManager` field, pnpm store cached):

1. **quality**: `pnpm install --frozen-lockfile` → build `@amtsbrief/shared` → `typecheck` → `lint` (workspaces) → `pnpm lint:root` (shared ESLint baseline) → `pnpm format:check` → `test` (workspaces, with `--if-present`).
2. **e2e** (needs quality): Postgres + Redis as service containers, MinIO started with `docker run` (service containers cannot pass `server /data`), bucket created private, Prisma migrations, build, Playwright (chromium) with mock providers, HTML report uploaded as an artifact.
3. **compose**: `docker compose config` for both profiles, infra services reach healthy, bucket init succeeds, app images built if Dockerfiles exist.

Not done yet (deliberately): deployment job (needs a target + secrets, comes with the demo deploy), coverage threshold enforcement (add `coverage.thresholds` to each Vitest config when the api has services), Dependabot / CodeQL.

## 6. PR review checklist

Reviewer: brief-qa. Copy into the PR description; every box needs a yes or an explicit "n/a, because …".

**Spec & contract**

- [ ] Every AC the PR claims is covered by a test in the traceability table (table updated in this PR).
- [ ] Behaviour matches `api.md` exactly: paths, status codes, error `code`s, error shape. No contract change without a brief-pm change first.
- [ ] Prisma schema matches `data-model.md`; migration included and reversible-in-dev.
- [ ] DTOs come from `@amtsbrief/shared`; no duplicated types.
- [ ] New env vars are in `.env.example`, `docker-compose.yml` and `ci.yml`.

**Security**

- [ ] Every new `/letters*` route is authenticated and scopes queries by `userId` (cross-user access → 404).
- [ ] Input validated at the boundary (zod / pipes); file type by magic bytes; size limits enforced.
- [ ] No secrets in code, fixtures or logs; cookies httpOnly + SameSite=Lax (+ Secure in production).
- [ ] Rate limit on login retained; passwords hashed with argon2id; no user enumeration (login and 404 messages).
- [ ] Presigned URLs short-lived; bucket stays private; no user-controlled storage keys or SSRF-able URLs.
- [ ] Dependencies added are necessary, maintained and pinned via the lockfile.

**GDPR / PII**

- [ ] No letter content, OCR text, names, IBANs or tax IDs in logs, error messages, analytics or test snapshots (log `letterId` only).
- [ ] PII is masked before text reaches the LLM; the masker test covers any new field.
- [ ] Any new place data is stored is covered by delete (cascade + storage object) and by the retention rules in spec `7.
- [ ] Temporary files (rasterised pages) are removed in `finally`.
- [ ] Fixtures and samples are fabricated or fully redacted; no real names, addresses, IDs.
- [ ] LLM provider configuration: zero-retention / EU region noted in the PR if the provider changed.

**Accessibility (WCAG 2.2 AA)**

- [ ] axe passes (0 serious/critical) for each new or changed page in en, de and zh.
- [ ] Fully keyboard operable, logical focus order, visible focus, focus moved sensibly after dialogs/route changes.
- [ ] Meaning never conveyed by colour alone (urgency badge has text); contrast ≥ 4.5:1.
- [ ] Form inputs have labels; errors are announced (`role="alert"` / `aria-live`); images have alt text; `lang` attribute follows the locale.
- [ ] Loading, empty and error states exist for every data view (AC6.2).

**Quality**

- [ ] `pnpm typecheck && pnpm lint && pnpm lint:root && pnpm format:check && pnpm test` green locally and in CI.
- [ ] Tests assert behaviour (HTTP/DOM/public interfaces), cover failure paths, and use fixed clocks for date logic.
- [ ] Conventional Commit messages in English, small logical commits; docs in English.
- [ ] No `.only`, `console.log` of user data, commented-out code or unexplained `test.skip`.
