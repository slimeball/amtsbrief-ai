# Sample letters

**Everything in this folder is fabricated.** Names (Max Mustermann, Erika Musterfrau), places
(Musterstadt, Musterstraße, Beispielweg), tax numbers, insurance numbers, case numbers and IBANs
(the `DE00 …` range) are invented and do not belong to any real person or authority. Every page
carries the footer **“FICTIONAL SAMPLE – NOT A REAL DOCUMENT”**. Never add real or merely
"anonymised-looking" letters here.

Owner: brief-qa.

## Files

Each letter `<id>` has four files:

| File                 | Purpose                                                                              |
| -------------------- | ------------------------------------------------------------------------------------ |
| `<id>.pdf`           | Clean one-page PDF (image-only, 200 dpi), like a scanned letter                      |
| `<id>.jpg`           | "Photo" variant of the same page: slight rotation, uneven lighting, noise, mild blur |
| `<id>.txt`           | Exact ground-truth text of the page, line by line (UTF-8)                            |
| `<id>.expected.json` | Expected `LetterAnalysis` (schema in `packages/shared`) for that letter              |

| id                                 | Letter                                          | Contains                                                                                  |
| ---------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `finanzamt-fabricated-01`          | Finanzamt tax assessment / payment demand       | amount 1.234,56 EUR, deadline 18.12.2026, urgency HIGH (≤ 7 days from the reference date) |
| `auslaenderbehoerde-fabricated-01` | Ausländerbehörde appointment + document request | deadline 21.12.2026, no amount, urgency HIGH (RESIDENCE with a deadline)                  |
| `krankenkasse-fabricated-01`       | Krankenkasse contribution notice                | monthly amount 412,30 EUR, deadline 15.01.2027, urgency LOW                               |

`finanzamt-fabricated-01.pdf` is the default upload in the Playwright happy path.

The urgency values assume the **reference date 2026-12-13** (the day the fixtures were written).
Urgency depends on "today" (AC4.5), so tests that compare urgency must freeze the clock at that
date, or only compare sender, deadlines and amounts.

Every `sourceQuote` in the `.expected.json` files is a verbatim substring of the matching `.txt`
on a single line. `samples/test/samples.test.ts` (Vitest, `pnpm --filter @amtsbrief/samples test`)
checks this, validates each expected file against `LetterAnalysisSchema`, and checks the
fictional markers.

## Regenerating

```bash
python3 samples/scripts/generate.py          # rewrites PDF, JPG, TXT and expected JSON
python3 samples/scripts/generate.py --check  # fails if the .txt/.expected.json differ from the script
```

Needs Python 3 with Pillow (numpy optional, used for the lighting gradient). Fonts: DejaVu Sans or
Liberation Sans; override with `SAMPLES_FONT` / `SAMPLES_FONT_BOLD`. The PDF/JPG bytes are not
guaranteed identical across machines (font versions, timestamps in PDF metadata); the `.txt` and
`.expected.json` files are the canonical fixtures.

## Using the fixtures in the mock providers (brief-api)

- **Mock OCR (`OCR_PROVIDER=mock`)**: return the contents of `samples/<id>.txt` as `ocrText` with a
  high `ocrConfidence` (e.g. 95). Pick `<id>` from the uploaded file name (`originalName`), e.g.
  `finanzamt-fabricated-01.pdf` or `.jpg` → `finanzamt-fabricated-01`. For unknown names fall back to
  `finanzamt-fabricated-01`. Optional failure modes for tests: a name containing `lowconf` →
  confidence 40 (AC3.2), a name containing `fail` → throw (AC3.3).
- **Mock LLM (`LLM_PROVIDER=mock`)**: for analysis, return `samples/<id>.expected.json` chosen by the
  same id (or by matching the OCR text against the `.txt` files). Because the quotes are verbatim
  substrings of the mock OCR text, the AC4.3 quote check passes. For explanations, return a fixed
  `LetterExplanation` per language (`en`, `zh`, `de_simple`).
- Locate the folder from the repo root (`samples/`), not relative to `dist/`, e.g. via a
  `MOCK_FIXTURES_DIR` env var defaulting to the repo `samples/` directory. The API container image must
  include `samples/` if the mock providers read from disk.
- Real Tesseract (`deu`, tesseract.js 6, tessdata_fast) read the JPG photo variants with mean
  confidence 94 and 96.5–99 % word recall; all source quotes were recognised verbatim. The only
  systematic errors were `DE00` → `DEOO` in the IBAN and the en dash `–` → `-` in the footer.
