# ADR 0001 — v1 architecture choices

Date: 2026-12-13 · Status: Proposed

| Decision | Why | Interview talking point |
|---|---|---|
| **zod in `packages/shared` as single source of truth**, JSON Schema generated from it | One definition drives API validation, frontend types and LLM structured output | "The LLM contract is type-checked like any other API." |
| **Analysis split from Explanation** | Extraction is language-neutral and done once; explanations are cheap per-language renderings cached per (letter, lang) | Cost control + instant language switching |
| **`sourceQuote` on every deadline/amount** | Makes hallucinations visible and testable | Trustworthy AI in a legal-adjacent domain |
| **PII masking before LLM call** | GDPR Art. 5(1)(c) data minimisation | Shows privacy-by-design, not bolted on |
| **Async pipeline with BullMQ** | OCR + LLM take 10–60 s; keeps API responsive, gives retries/backoff | Classic queue-based processing |
| **Polling in v1, SSE in v2** | Simplest thing that works; easy to test | Deliberate scope control |
| **Stateless JWT in httpOnly cookie** | No session table in v1; cookie prevents XSS token theft | Trade-off: revocation deferred to v2 |
| **404 instead of 403 for others' letters** | Avoid resource enumeration | OWASP awareness |
| **Integer cents for money, ISO dates** | No float errors, no locale ambiguity (DE `31.12.` vs US) | |
