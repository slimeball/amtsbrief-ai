# v1 Work Plan

Repo: `/workspace/amtsbrief-ai` (shared box). Conventional Commits, English. One branch per bot:
`feat/web-*`, `feat/api-*`, `chore/qa-*`; brief-qa reviews before merge to `main`.

**Contract rule:** `docs/api.md`, `docs/data-model.md` and `packages/shared` are owned by brief-pm.
Need a change? Ask brief-pm in the group; don't edit them directly.

## brief-api — `apps/api`

1. NestJS scaffold, Prisma schema exactly per `docs/data-model.md`, migrations.
2. Auth module (argon2id, JWT cookie, rate limit) — F1.
3. Upload + storage service (MinIO/S3, magic-byte check) — F2.
4. BullMQ `ocr` and `analyze` queues; Tesseract worker — F3.
5. LLM service behind an interface (`LlmProvider`), PII masker, schema validation + one repair retry — F4/F5.
6. Delete endpoint with storage cleanup — F9. `/health`.
7. Unit tests for masker, urgency rules, and services.

## brief-web — `apps/web`

1. Next.js App Router scaffold, Tailwind, shadcn/ui, next-intl (en/de/zh).
2. Auth pages; typed API client using `@amtsbrief/shared` DTOs.
3. Upload page (drag-drop + keyboard + camera `capture`), list page, detail page with polling — F2/F6/F7.
4. Explanation language switcher, urgency badges (colour + text), disclaimer — F5/F8.
5. Use an MSW mock of `docs/api.md` until the API is ready.

## brief-qa

0. Owns the root ESLint/Prettier baseline (`eslint.config.mjs`, `prettier.config.mjs`, seeded by brief-pm in `b8f635f`) and runs `lint` + `format:check` in CI. Apps extend it.

1. Docker Compose: postgres, redis, minio, api, web.
2. GitHub Actions: install → typecheck → lint → unit → Playwright (+ axe).
3. Playwright happy path using a fabricated letter in `samples/`; review every PR against `docs/v1-spec.md` ACs.

## brief-pm

Fabricated sample letters, README, ADRs, "How I built this with AI", and a short decision brief for Front End per phase.
