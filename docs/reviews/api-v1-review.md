# API v1 review (brief-api, `feat/api-v1`)

Reviewer: brief-qa · Scope: backend only (`apps/api`) · Head reviewed: `8b6c0d0` (rebased on main `b944c1e`), read-only.
Main has since moved to `2cf893b` (explanation status table, generic `NOT_FOUND`, degraded startup). Items that differ from that
decision are listed as **pending per 2cf893b** (brief-api is implementing them) and are _not_ counted as blockers.

## Verdict

**No blockers.** The backend is in good shape: auth, upload validation, IDOR, GDPR delete and PII masking all behave as specified
against real Postgres/Redis/MinIO. Two should-fix items (malformed cursor → 500; Prisma error text in logs) and the pending
2cf893b items remain.

## Verification

| Check                                                                                                           | Result                                                                                                        |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`, `pnpm lint`, `pnpm format:check` (clean worktree of 8b6c0d0)                                  | pass (lint: 1 warning in packages/shared, 0 errors)                                                           |
| `pnpm --filter @amtsbrief/api test`                                                                             | 77 passed                                                                                                     |
| `pnpm --filter @amtsbrief/api build`                                                                            | pass                                                                                                          |
| `prisma migrate deploy` on empty DB `amtsbrief_qa` (shared Postgres 17; compose uses 16 — note only)            | pass, "No pending migrations" on re-run                                                                       |
| `apps/api/scripts/smoke.sh` against our instance (:53000, DB `amtsbrief_qa`, Redis DB 1, bucket `amtsbrief-qa`) | **39 passed, 0 failed** (incl. MinIO object gone after DELETE, DB rows gone, 503 degraded with Redis stopped) |
| Our Playwright API specs (`e2e/tests/api`, `E2E_APP_READY=1 E2E_API_URL=…:53000/api/v1`)                        | 15 pass, 3 fail — all 3 expected, see S1, P1, P2                                                              |
| Manual probes (IDOR, presigned URL, cookie flags, enumeration, rate limit, magic bytes)                         | pass, see below                                                                                               |
| Dockerfile build                                                                                                | **not run** (no Docker on the box); read-only review below                                                    |
| Real HEIF decode, real LLM                                                                                      | not run (mock providers only)                                                                                 |

## Blockers

None.

## Pending per 2cf893b (not blockers; brief-api is on them)

- **P1 – Unknown route returns `LETTER_NOT_FOUND`.** `src/common/error.filter.ts:20` maps every 404 to `LETTER_NOT_FOUND`.
  Use `NOT_FOUND` (now in `ApiErrorCode`) for route-level 404s and keep `LETTER_NOT_FOUND` for `AppError` thrown by the letters service.
  Test: `e2e/tests/api/letters.spec.ts` "unknown route -> 404 NOT_FOUND".
- **P2 – Explanation status table.** `src/processing/explanation.service.ts:49` answers 409 `LETTER_NOT_READY` for in-progress letters.
  Per 2cf893b: 202 `{status:"GENERATING"}` for UPLOADED/OCR_PROCESSING/ANALYZING, 409 only for FAILED. Test: "explanation status table".
- **P3 – Boot without Redis/DB/storage.** `src/main.ts:10` awaits `NestFactory.create`, which fails if a dependency is unreachable at boot.
  Endorsed: boot anyway and let `/health` report 503 (the 503 itself already works — smoke checks it). When implementing,
  verify BullMQ reconnects (ioredis `maxRetriesPerRequest: null` on workers, queue producers should fail fast with 503/500 rather than hang on upload while Redis is down)
  and that `PrismaService` uses lazy connect.

## Should-fix

- **S1 – Malformed cursor yields 500, not 400.** `src/letters/list-cursor.ts:25-37` only checks that the fields are strings.
  A decodable cursor with a non-date `c` (or non-UUID `i`, non-date `d`) reaches Prisma (`new Date("Invalid Date")`,
  `letters.service.ts:76`) and fails with `PrismaClientValidationError` → 500 INTERNAL_ERROR (reproduced).
  Fix: validate with zod (`c`/`d` parse to valid dates, `i` is a UUID) inside `decodeCursor`; add a unit test in `list-cursor.test.ts`.
  Test: "malformed cursor -> 400 VALIDATION_ERROR".
- **S2 – Prisma error text is logged for 5xx.** `src/common/error.filter.ts:36-37` logs `name: message`. Prisma messages embed the
  full query arguments (reproduced in the log: user id, cursor values; for other queries it can contain OCR text / analysis JSON).
  PII/OCR text must never reach logs (testing.md checklist). Fix: log only `exception.name` (+ Prisma `code` if present) and the request id.
- **S3 – `sourceQuote` accepted against the PII-masked text** (`analysis.service.ts:56`, `ai/source-quotes.ts:16`). Assessment:
  _not a hallucination risk_ — the masked text is a deterministic transform of the OCR text and the model only saw the masked text,
  so a quote that matches it is still grounded. _Small PII/UX risk_: a quote can contain placeholders (e.g. `[IBAN_1]`) which the UI
  would show as the "source". Fix: when the match is only against the masked text, un-mask the placeholders before persisting
  (map back from `masked.counts`/replacement table) so the UI always shows original text; add a test with an IBAN in the quote.
  Also make sure the masked string never goes to logs (currently only counts are logged — good).
- **S4 – Rate limiter is in-memory** (`app.module.ts:23`). Fine for one instance and the demo; document it, and use Redis storage before running >1 replica. Register is 10/min per IP, login 5/min per IP+email, global 120/min — matches docs.
- **S5 – Purge scheduling is only unit-tested.** `retention.service.ts` + `test/pipeline.test.ts:189` verify the 30-day cutoff with a frozen
  `Clock` (storage included — good), but the BullMQ scheduler (`processors.ts:93-95`, `0 3 * * *` Europe/Berlin) is untested.
  Suggest an integration test that calls `upsertJobScheduler` twice (idempotent: one scheduler) and a manual `purge-failed` job run.
- **S6 – Delete does not remove queued/active jobs** (`letters.service.ts:109-119`). Processors treat a missing letter as a no-op
  (`setStatus` returns false), so there is no data leak, but a worker may still run OCR/LLM (and upload derived data to storage)
  for a deleted letter between the storage purge and the job check. Suggest: the processors re-check existence before writing to storage, or remove waiting jobs by id on delete.
  Orphan check after a delete during processing is worth an integration test.

## Nits

- **N1** `Dockerfile:31` runs `npx prisma migrate deploy` at container start: fine for compose/demo; with >1 replica run it as a one-off job. `npx` needs `prisma` in the pruned prod deps — verify in the first real build (not run here).
- **N2** Dockerfile has no `HEALTHCHECK`; compose defines one on `/health`. Add one if the image is used outside compose.
- **N3** Local Postgres is 17, compose uses 16 — pin both to one major to avoid migration surprises.
- **N4** `lint` prints one warning in `packages/shared` (pm-owned); not an API issue.
- **N5** `JWT_SECRET` has no minimum-length check at boot in `config/env.ts` — require ≥ 32 chars when `NODE_ENV=production`.
- **N6** Presigned URL host: `S3_PUBLIC_ENDPOINT` must be browser-reachable (compose: `localhost:9000`, not `minio:9000`). Documented in `.env.example`; worth one line in `apps/api/README.md`.

## Checklist results (what was verified and how)

| Area                       | Result                                                                                                                                                                                                                | Evidence                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Password hashing           | argon2id, m=19456 KiB, t=2, p=1 (OWASP minimum)                                                                                                                                                                       | `auth/password-hasher.ts:4-12`                                                        |
| Session cookie             | `ab_session`, httpOnly, SameSite=Lax, `secure` from `COOKIE_SECURE` (must be true in prod), path `/`, 7-day maxAge                                                                                                    | `auth/auth.controller.ts:72-77`; e2e "login sets httpOnly SameSite=Lax cookie"; smoke |
| Rate limiting              | register 10/min/IP, login 5/min per IP+email → 429 `RATE_LIMITED`                                                                                                                                                     | `auth.controller.ts:31,44`, `throttler.guard.ts`                                      |
| User enumeration           | wrong password and unknown email both 401 `INVALID_CREDENTIALS`; dummy-hash verify equalises timing; register leaks via 409 `EMAIL_TAKEN` (accepted by spec AC1.1)                                                    | `auth.service.ts`, e2e, smoke                                                         |
| Upload validation          | magic-byte sniffing (text named .pdf → 415), 10 MB → 413, 6 pages → 422 `TOO_MANY_PAGES`, unsupported → 415, filename sanitised, HEIC/HEIF → JPEG                                                                     | `letters/file-inspection.ts`; smoke; e2e                                              |
| IDOR                       | user B gets 404 (not 403) for read/file/explanation/delete of A's letter; queries scoped by `userId`                                                                                                                  | e2e AC1.4                                                                             |
| Presigned URL              | `/file` → 302 to a 5-minute presigned GET; no public bucket                                                                                                                                                           | `letters.service.ts:13,105`; e2e AC2.3                                                |
| PII masking before LLM     | IBAN, tax ID, SV-number, birth date, e-mail, phone masked; only masked text sent (`letterText: masked.text`)                                                                                                          | `ai/pii-masker.ts`, `analysis.service.ts:40-52`; unit tests                           |
| Logging                    | only ids/counts/confidence logged on the happy path; **but** see S2 for 5xx                                                                                                                                           | `analysis.service.ts:41`, `ocr-pipeline.service.ts:37`                                |
| Schema validation + repair | output validated with shared zod schema, 1 repair retry, job retry 3 = 4 attempts with backoff                                                                                                                        | `analysis.service.ts`, `queues/queues.ts`; `pipeline.test.ts`                         |
| sourceQuote verification   | unverifiable quotes trigger repair/fail; see S3                                                                                                                                                                       | `ai/source-quotes.ts`                                                                 |
| GDPR delete                | storage prefix removed, then DB row; Analysis/Explanation cascade; 204 then 404                                                                                                                                       | smoke (rows + MinIO object gone); see S6 for in-flight jobs                           |
| 30-day FAILED purge        | cutoff verified with frozen clock incl. storage; scheduler untested                                                                                                                                                   | `test/pipeline.test.ts:189`; S5                                                       |
| Error format               | `{ error: { code, message } }` everywhere; codes from shared `ApiErrorCode`; route-404 pending (P1), cursor 500 (S1)                                                                                                  | e2e, smoke                                                                            |
| Dockerfile                 | multi-stage (`node:22-bookworm-slim`), `pnpm deploy --prod` (no dev deps), `USER node`, poppler-utils installed, `samples/` copied, no secrets baked in (`.env` excluded by root `.dockerignore`) — **build not run** | `apps/api/Dockerfile`                                                                 |
| /health                    | root path, 200 ok / 503 degraded with `"ok"\|"down"` per dependency (redis-down reproduced by smoke)                                                                                                                  | `health/health.controller.ts`; smoke                                                  |
| brief-api deviations       | extra error codes → now in shared enum ✔; 409/202 explanation → superseded by 2cf893b (P2); 503 degraded ✔; retry 3 = 4 attempts ✔; masked-text quotes → S3                                                           |                                                                                       |

## Follow-ups for QA

- Run the Dockerfile build and `docker compose --profile app up` in CI (the `compose` job validates config only).
- Re-run `e2e/tests/api` after brief-api lands P1/P2/S1; all three specs are already in the repo and currently fail by design.
