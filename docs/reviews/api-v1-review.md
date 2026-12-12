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

## Re-review @ ca311f4

Head: `ca311f4` (rebased on main `f328510`, which adds the `SERVICE_UNAVAILABLE` 503 code). Reviewed read-only in a temporary clone; isolated resources: DB `amtsbrief_qa`, Redis DB 1, bucket `amtsbrief-qa`, API on :53000. Mock fixtures were taken from `chore/qa-infra`'s `samples/`, because `samples/` on the API branch only contains `.gitkeep` (an earlier smoke run without them failed for that reason alone).

### Verdict

**Approve.** All findings from the first review and all "pending per 2cf893b" items are fixed, and the Redis-down upload hang is fixed. Remaining items are nits.

### Verification

| Check                                                                                                  | Result                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`, `lint`, `format:check`, `build`                                                      | pass (lint: 1 pre-existing warning in `packages/shared`)                                                                                                                                                 |
| `pnpm --filter @amtsbrief/api test`                                                                    | 103 passed                                                                                                                                                                                               |
| `prisma migrate deploy` on `amtsbrief_qa`                                                              | pass                                                                                                                                                                                                     |
| `apps/api/scripts/smoke.sh` (uses its own throw-away Redis on 6397–6399 and API ports 4101, 4103–4105) | **51 passed, 0 failed**, incl. boot with Redis/DB/storage down, READY after Redis reconnects, "upload with Redis down = 503 SERVICE_UNAVAILABLE", "fails fast (2 s)"                                     |
| Playwright `e2e/tests/api`                                                                             | **18/18 passed** (previously 3 failures: NOT_FOUND, explanation table, cursor)                                                                                                                           |
| Manual probes                                                                                          | malformed cursor → 400 `VALIDATION_ERROR`; unknown route → 404 `NOT_FOUND`; sample letter READY, urgency HIGH, quotes are original text; 3 letters deleted right after upload → all 204, no error in log |

### Previous items

| Item                                    | Status       | Evidence                                                                                                                                     |
| --------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 unknown route → `NOT_FOUND`          | fixed        | `error.filter.ts:20`; probe + e2e                                                                                                            |
| P2 explanation 202/409 table            | fixed        | `explanation.service.ts`: 409 only for `FAILED`, otherwise cached/202; e2e                                                                   |
| P3 boot with dependencies down          | fixed        | Prisma connects lazily and logs a warning (`prisma.service.ts`); retention schedule registered via background retry (`processors.ts`); smoke |
| S1 malformed cursor → 500               | fixed        | `list-cursor.ts` validates with zod (ISO date, parseable timestamp, UUID); probe + e2e                                                       |
| S2 Prisma message in 5xx logs           | fixed        | `describeError` logs name, code, request id only (`error.filter.ts:26-43`)                                                                   |
| S3 masked placeholders in `sourceQuote` | fixed        | see below                                                                                                                                    |
| S4 in-memory rate limiter               | fixed        | `redis-throttler.storage.ts`: Redis counters, in-memory fallback, 1 s timeout                                                                |
| S5 03:00 scheduler untested             | fixed        | `maintenance-scheduler.test.ts`                                                                                                              |
| S6 delete leaves queued jobs            | fixed        | `hardDelete` calls `removeLetterJobs`; OCR worker stops quietly if the object/row vanished (`ocr-pipeline.service.ts`)                       |
| Upload hangs while Redis is down        | **resolved** | 2 s queue probe before any write, 2 s timeout on enqueue, rollback; smoke + `upload-queue-down.test.ts`                                      |

### Spot-checks

**Un-masking (`ai/quote-restore.ts`, `ai/pii-masker.ts`).** The LLM still receives only `masked.text` (analysis and explanation both call `maskPii`), and logs contain only mask counts. `spans` (placeholder → original) live in memory only. After the model's quotes pass verification against original-or-masked text, `restoreSourceQuotes` maps each quote back to the original; if a quote cannot be restored to text found in the original, the letter is marked `FAILED` (`analysis.service.ts:72-78`). So persisted quotes are verified against the original text, as ADR 0002 describes. Probed directly: masked quotes restore to the right occurrence when context disambiguates, and repeated placeholders spanning context restore correctly.

**Cancellation race.** Queued jobs are removed by deterministic id; active jobs cannot be removed, and the workers re-check existence (`updateMany` count / `count`) before writing, and analysis re-checks after a failed persist. Deleting right after upload produced no errors. Residual window: a worker that has already passed its existence check can finish and enqueue the next stage for a deleted letter; that next job then exits early, so no data is recreated. Acceptable.

**Upload probe/rollback (`letters.service.ts`).** The probe runs before `storage.put`, so a Redis outage at that point leaves no row or object. If the enqueue fails or exceeds 2 s, `removeLetterJobs` runs and the outer catch deletes the row and the stored prefix, and the client gets 503. Races worth noting (nits, not blocking):

- The timed-out `enqueueOcr` promise is not cancelled. With BullMQ's offline queue the `add` can still be delivered after Redis recovers, possibly after `removeLetterJobs` already ran, leaving a job for a letter that was rolled back. The OCR worker returns early when the letter is missing, so this is harmless, but the job record lingers until cleaned up.
- `removeLetterJobs` waits up to 3 s, so a 503 caused by a hanging enqueue can take about 2 s + 3 s ≈ 5 s, plus the DB/storage cleanup.
- If enqueue succeeds but the client times out or the response is lost, behaviour is unchanged from before.

### Remaining issues (nits)

- **N-R1** `restoreQuote`: a quote that ends in the middle of a placeholder is not expanded to the whole value. Probed: `"IBAN: [IBA"` restored to `"IBAN: DE89 3704 0044 0532 0130 "`, which passes the original-text check because it is a prefix. The result is a truncated (not invented) quote. Suggest returning null, or expanding, when `rawEnd` falls inside a placeholder, plus a test.
- **N-R2** A quote consisting only of a placeholder (e.g. `"[IBAN]"`) is restored to the first occurrence, which may be the wrong IBAN if the letter has several. Low impact; prefer treating context-free placeholder-only quotes as unverifiable.
- **N-R3** Late-delivered enqueue after rollback (above).
- **N-R4** Carried over: Dockerfile build not run here (no Docker); `JWT_SECRET` minimum length; local Postgres 17 vs compose 16.
- `samples/` is empty on `feat/api-v1`; the fixtures come from `chore/qa-infra`. Make sure they are merged before relying on mock fixtures in the API image.
