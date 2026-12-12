# AmtsBrief AI

> Understand German official letters ("Amtsbriefe") in seconds: upload a photo, get a plain-language
> explanation in English, Chinese or simple German, plus every deadline, amount and next step.

**Status:** v1 in design. See [`docs/v1-spec.md`](docs/v1-spec.md).

## Why

Letters from the Finanzamt, Ausländerbehörde or Krankenkasse are hard to read even for native
speakers. Missing a _Frist_ can cost money or a residence permit. AmtsBrief AI turns them into a
to-do list — with every extracted fact linked back to a verbatim quote from the letter.

## Architecture

```
apps/web  (Next.js, TS, Tailwind, shadcn/ui) ──► apps/api (NestJS) ──► PostgreSQL (Prisma)
                                                    │        ├──► S3-compatible storage (MinIO locally)
                                                    │        └──► Redis + BullMQ ──► OCR worker (Tesseract)
                                                    │                               └► LLM (JSON-Schema-constrained)
packages/shared — zod schemas, DTOs and generated JSON Schemas used by web, api and the LLM
```

| Path              | Purpose                                         |
| ----------------- | ----------------------------------------------- |
| `apps/web`        | Next.js frontend                                |
| `apps/api`        | NestJS API + BullMQ workers                     |
| `apps/mobile`     | Reserved for v3                                 |
| `packages/shared` | Single source of truth for types and schemas    |
| `docs`            | Spec, data model, API contract, ADRs            |
| `e2e`             | Playwright tests                                |
| `samples`         | Fabricated / fully redacted sample letters only |

## Quick start

_Coming with v1 (`docker compose up`)._

## Privacy (GDPR)

- Data minimisation: personal identifiers are masked before text reaches the LLM.
- Storage is private; files are served through 5-minute presigned URLs.
- Right to erasure: deleting a letter removes the file and all derived data (cascade).
- No letter content in logs. Sample data is fabricated.

## Docs

- [v1 spec & acceptance criteria](docs/v1-spec.md)
- [Data model](docs/data-model.md)
- [REST API](docs/api.md)
- [Architecture decisions](docs/decisions/)
- [Work plan](docs/v1-plan.md)

## How I built this with AI

_To be written as the project progresses: the multi-agent setup (PM, frontend, backend, QA),
how the shared schema contract kept agents consistent, and where human review was decisive._

## License

MIT
