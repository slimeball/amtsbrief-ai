# AmtsBrief AI — v1 Product Spec

Status: **Draft for review** · Owner: brief-pm · Last updated: 2026-12-13

## 1. Problem

Expats in Germany receive official letters (Finanzamt, Ausländerbehörde, Krankenkasse,
Jobcenter, Rundfunkbeitrag…) written in dense bureaucratic German. Missing a deadline can
mean fines, lost benefits or residence-permit trouble. AmtsBrief AI reads the letter, explains
it in plain language and tells the user **what to do and by when**.

## 2. v1 scope (MVP)

| ID  | Feature                                                                                    | Owner    |
| --- | ------------------------------------------------------------------------------------------ | -------- |
| F1  | Sign up / sign in / sign out (email + password)                                            | api, web |
| F2  | Upload a letter (PDF, JPG, PNG, HEIC/HEIF; camera capture on mobile web)                   | api, web |
| F3  | OCR (Tesseract `deu`), async job                                                           | api      |
| F4  | AI structured analysis validated by `LetterAnalysis` JSON Schema                           | api      |
| F5  | Explanation in **en / zh / de-simple** (user picks; switchable on detail page)             | api, web |
| F6  | Letter list (status, sender, deadline, urgency; sorted by nearest deadline)                | web      |
| F7  | Letter detail (original image, OCR text, summary, action items, deadline, amount, urgency) | web      |
| F8  | UI in en / zh / de (next-intl), WCAG 2.2 AA                                                | web      |

**Out of scope for v1** (v2+): deadline reminders, reply drafts, follow-up chat, account
deletion/export UI, "high-accuracy" LLM-vision OCR mode, mobile app, RAG.
v1 still ships a _hard delete of a single letter_ (F9) because GDPR-by-design is a core story.

| F9 | Delete a single letter (DB row + stored file + derived data) | api, web |

## 3. User flow

```
Sign in → Upload → [status: UPLOADED → OCR_PROCESSING → ANALYZING → READY | FAILED]
       → Letter detail (poll every 2s until READY/FAILED) → switch explanation language
```

## 4. Acceptance criteria

### F1 Auth

- AC1.1 Register with email + password (min 10 chars); duplicate email → 409.
- AC1.2 Login returns an httpOnly, Secure, SameSite=Lax session cookie (JWT, 7 days).
- AC1.3 Every `/letters*` endpoint returns 401 without a valid session.
- AC1.4 A user can never read/delete another user's letter (→ 404, not 403, to avoid enumeration).

### F2 Upload

- AC2.1 Accepts PDF/JPG/PNG/HEIC/HEIF up to **10 MB**, max 5 pages; else 415 `UNSUPPORTED_TYPE` / 413 `FILE_TOO_LARGE` / 422 `TOO_MANY_PAGES` with a clear message. Page count is checked at upload for PDFs and before OCR for multi-frame images.
- AC2.2 MIME type checked by magic bytes, not file extension.
- AC2.3 File stored in S3-compatible storage under `users/{userId}/letters/{letterId}/original.{ext}`; never public.
- AC2.4 Response returns within 1 s with `status=UPLOADED`; processing is async (BullMQ).

### F3 OCR

- AC3.1 Tesseract with `deu` language pack; PDFs rasterised at 300 dpi.
- AC3.2 OCR text + mean confidence persisted; confidence < 60 → `analysis.warnings` contains `LOW_OCR_CONFIDENCE`.
- AC3.3 Job retries 3× with exponential backoff, then `status=FAILED` with `failureReason`.

### F4 AI analysis

- AC4.1 LLM output **must validate** against `LetterAnalysisSchema` (`packages/shared`). Invalid → one repair retry → else FAILED.
- AC4.2 Extracts: sender authority + category, letter date, reference number (Aktenzeichen / Steuernummer), deadlines (ISO date + what is due), amounts (EUR, cents as integer), urgency (`LOW|MEDIUM|HIGH|CRITICAL`), action items.
- AC4.3 Every extracted deadline/amount carries a `sourceQuote` copied verbatim from the OCR text (anti-hallucination; UI shows it on hover/focus). A quote passes if it is found verbatim in either the raw OCR text or the PII-masked text sent to the LLM.
- AC4.4 PII minimisation: before sending to the LLM, IBANs, tax IDs and birth dates are masked (`[IBAN]`, `[TAX_ID]`…) unless needed for extraction; masking is unit-tested.
- AC4.5 Urgency rules: deadline ≤ 7 days or category `ENFORCEMENT`/`RESIDENCE` with deadline → at least HIGH; past deadline → CRITICAL.

### F5 Explanation languages

- AC5.1 `en`, `zh`, `de-simple` (A2-level German). Default = UI language.
- AC5.2 Switching language on detail page generates and caches the explanation (no re-OCR); subsequent switches are instant.

### F6 List / F7 Detail

- AC6.1 List shows sender, category, received date, nearest deadline (relative + absolute), urgency badge (colour **and** text), status.
- AC6.2 Empty state with upload CTA; skeleton loading; error state with retry.
- AC7.1 Detail shows original (image viewer / PDF page), OCR text (collapsible), summary, action checklist, deadlines, amounts.
- AC7.2 A visible disclaimer: "Not legal advice."

### F8 i18n & accessibility

- AC8.1 All UI strings in message files; no hard-coded copy. Locales: en (default), de, zh.
- AC8.2 axe-core: 0 serious/critical violations on all pages (enforced in Playwright).
- AC8.3 Fully keyboard operable; visible focus; upload works via keyboard; contrast ≥ 4.5:1.

### F9 Delete

- AC9.1 `DELETE /letters/:id` removes file in storage, OCR text, analyses, explanations; returns 204.
- AC9.2 Deleted letter no longer appears in list; storage object verified absent in integration test.

## 5. Non-functional

- Privacy: EU region storage assumed; no letter content in logs (log `letterId` only); LLM provider configured with zero-retention where available.
- Performance: p95 end-to-end (upload → READY) < 60 s for a 2-page letter.
- Quality gates (CI): typecheck, lint, unit tests (≥ 80 % lines in `packages/shared` and api services), Playwright smoke + axe.
- Samples: only fabricated or fully redacted letters in `samples/`.

## 6. Definition of Done (v1)

All ACs above pass, CI green, `docker compose up` runs the full stack locally, README quick-start works on a clean machine, demo deployed.

## 7. Data retention

- Original file, OCR text, analysis and explanations are kept **until the user deletes the letter** (v2 adds account deletion + export).
- Letters stuck in `FAILED` are purged automatically after **30 days** (daily BullMQ repeatable job).
- Raster images created during OCR are temporary and deleted as soon as the job finishes.
- Account deletion (v2) cascades to all letters and storage objects within 24 h.
