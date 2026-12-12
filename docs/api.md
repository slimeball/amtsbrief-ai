# REST API (v1)

Owner: brief-pm — **only brief-pm changes this contract.** Base path `/api/v1`. JSON, camelCase.
Auth: httpOnly cookie `ab_session`. Request/response types are exported from `@amtsbrief/shared`.

## Error shape (all endpoints)

```json
{ "error": { "code": "LETTER_NOT_FOUND", "message": "Human readable", "details": {} } }
```

`code` is the `ApiErrorCode` enum in `@amtsbrief/shared`:
`VALIDATION_ERROR` 400 · `UNAUTHENTICATED` 401 · `INVALID_CREDENTIALS` 401 · `NOT_FOUND` 404 (unknown route) · `LETTER_NOT_FOUND` 404 ·
`EMAIL_TAKEN` 409 · `LETTER_NOT_READY` 409 · `FILE_TOO_LARGE` 413 · `UNSUPPORTED_TYPE` 415 ·
`FILE_REQUIRED` 400 · `TOO_MANY_PAGES` 422 · `RATE_LIMITED` 429 · `INTERNAL_ERROR` 500 · `SERVICE_UNAVAILABLE` 503 (a dependency such as Redis/DB/storage is down; fail fast, client may retry)

## Auth

| Method | Path             | Body                             | Success             | Errors                         |
| ------ | ---------------- | -------------------------------- | ------------------- | ------------------------------ |
| POST   | `/auth/register` | `{ email, password, uiLocale? }` | 201 `User` + cookie | 400, 409 `EMAIL_TAKEN`         |
| POST   | `/auth/login`    | `{ email, password }`            | 200 `User` + cookie | 401 `INVALID_CREDENTIALS`, 429 |
| POST   | `/auth/logout`   | –                                | 204 (clears cookie) | –                              |
| GET    | `/auth/me`       | –                                | 200 `User`          | 401                            |

`User = { id, email, uiLocale, createdAt }`. Login rate-limited: 5/min per IP+email.

## Letters

| Method | Path                              | Body                                                       | Success                                                                                                            | Errors                                                                                                    |
| ------ | --------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| POST   | `/letters`                        | `multipart/form-data` field `file`, optional `explainLang` | 201 `LetterSummary` (`status=UPLOADED`)                                                                            | 413 `FILE_TOO_LARGE`, 415 `UNSUPPORTED_TYPE`, 422 `TOO_MANY_PAGES` (> 5 pages), 503 `SERVICE_UNAVAILABLE` |
| GET    | `/letters`                        | query `cursor?`, `limit?=20`                               | 200 `{ items: LetterSummary[], nextCursor: string\|null }` sorted by `nextDeadline asc nulls last, createdAt desc` | 401                                                                                                       |
| GET    | `/letters/:id`                    | –                                                          | 200 `LetterDetail`                                                                                                 | 404                                                                                                       |
| GET    | `/letters/:id/file`               | –                                                          | 302 to presigned URL (TTL 5 min)                                                                                   | 404                                                                                                       |
| GET    | `/letters/:id/explanations/:lang` | `lang ∈ en\|zh\|de_simple`                                 | 200 `LetterExplanation`; 202 `{ status: "GENERATING" }` if being created                                           | 404                                                                                                       |
| DELETE | `/letters/:id`                    | –                                                          | 204                                                                                                                | 404                                                                                                       |

```ts
LetterSummary = {
  id,
  status,
  originalName,
  senderName,
  category,
  urgency,
  nextDeadline,
  createdAt,
};
LetterDetail =
  LetterSummary &
  { failureReason, mimeType, pageCount, ocrText, ocrConfidence, analysis: LetterAnalysis | null };
```

Clients poll `GET /letters/:id` every 2 s while `status ∉ {READY, FAILED}` (SSE planned for v2).

### Explanation status rules

| Letter status                               | Explanation cached?  | Response                |
| ------------------------------------------- | -------------------- | ----------------------- |
| `UPLOADED` / `OCR_PROCESSING` / `ANALYZING` | –                    | 202 `GENERATING`        |
| `READY`                                     | yes                  | 200 `LetterExplanation` |
| `READY`                                     | no (being generated) | 202 `GENERATING`        |
| `FAILED`                                    | –                    | 409 `LETTER_NOT_READY`  |

409 means "will never succeed, stop polling"; 202 means "poll again".

## Health

Served at the **root**, outside `/api/v1`, so container/LB probes don't depend on API versioning.

`GET /health` → 200 `{ status: "ok", db: "ok", redis: "ok", storage: "ok" }` (unauthenticated).
The API must start even if Redis/DB/storage are unreachable. If any dependency is down → 503 `{ status: "degraded", db, redis, storage }` with each value `"ok" | "down"`.
