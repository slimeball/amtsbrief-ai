# @amtsbrief/api

NestJS backend for AmtsBrief AI. Contract: [docs/api.md](../../docs/api.md), data model:
[docs/data-model.md](../../docs/data-model.md), shared schemas: `@amtsbrief/shared`.

## Architecture

```
POST /api/v1/letters ──► magic-byte check ──► S3 (users/{u}/letters/{id}/original.ext) ──► DB row (UPLOADED)
                                                                                          │ BullMQ "ocr"
        OcrPipelineService: rasterise PDF @300 dpi (temp dir, always removed) → OcrProvider ─► OCR_PROCESSING → ANALYZING
                                                                                          │ BullMQ "analyze"
        AnalysisService: maskPii → LlmProvider (JSON Schema) → zod + sourceQuote check → 1 repair → urgency rules → READY
                                                                                          │ BullMQ "analyze" (job "explain")
        ExplanationService: one cached LetterExplanation per (letter, language)
Daily 03:00 Europe/Berlin (BullMQ "maintenance"): purge FAILED letters older than 30 days, incl. storage.
```

| Concern                                                                             | Where                            |
| ----------------------------------------------------------------------------------- | -------------------------------- |
| Env validation (zod, fails fast)                                                    | `src/config/env.ts`              |
| Unified error shape `{ error: { code, message, details? } }`                        | `src/common/error.filter.ts`     |
| Auth: argon2id, JWT in httpOnly `ab_session` cookie, 5/min login limit per IP+email | `src/auth/`                      |
| Upload limits (10 MB, 5 pages → 422 `TOO_MANY_PAGES`), magic bytes                  | `src/letters/file-inspection.ts` |
| Providers selected by `OCR_PROVIDER` / `LLM_PROVIDER` (mock by default)             | `src/ai/ai.module.ts`            |
| PII masking (IBAN, Steuer-ID/Steuernummer, SV-Nr., birth dates, email, phone)       | `src/ai/pii-masker.ts`           |
| Anti-hallucination: every deadline/amount quote must occur in the OCR text          | `src/ai/source-quotes.ts`        |
| Urgency floor (AC4.5), German calendar day                                          | `src/ai/urgency.ts`              |

Privacy: job payloads contain ids only; logs contain letter ids and counts, never letter content;
LLM error bodies are not logged (providers may echo prompts).

## Run locally

```bash
pnpm install
pnpm infra:up                         # postgres, redis, minio (brief-qa's docker-compose.yml)
cp apps/api/.env.example apps/api/.env  # then export it, e.g. set -a; . apps/api/.env; set +a
pnpm --filter @amtsbrief/api prisma:deploy
pnpm --filter @amtsbrief/api build && pnpm --filter @amtsbrief/api start
curl localhost:4000/health
```

Real providers: `OCR_PROVIDER=tesseract` (needs `pdftoppm` from poppler-utils; tesseract.js downloads
`deu.traineddata` once unless `TESSERACT_LANG_PATH` is set). `LLM_PROVIDER=mistral|azure-openai|openai`
with `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`.

## Smoke test against real services

```bash
/workspace/localinfra/infra.sh start   # Postgres, Redis, MinIO without Docker (see that folder's README)
cd apps/api && set -a && . ./.env && set +a && npx prisma migrate deploy && node dist/main.js &
SAMPLES=<path to samples/> ./apps/api/scripts/smoke.sh   # register → upload → READY → explanations → DELETE → DB + MinIO gone, 413/415/422, /health 503
```

The script needs `curl`, `jq`, `psql`, `mc`, `pdfunite` and `redis-server`; it never stops the shared Redis (it uses a throw-away one on :6391).

## Scripts

`typecheck`, `lint`, `test` (Vitest; no Postgres/Redis/S3 needed — in-memory fakes), `test:cov`,
`build`, `start`, `prisma:migrate`, `prisma:deploy`.
