import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { LetterAnalysis } from "@amtsbrief/shared";

/**
 * Deterministic fixtures for the mock OCR/LLM providers (tests, CI, E2E — never real API calls).
 * A fixture is samples/<name>.txt (OCR text) + optional samples/<name>.expected.json (LetterAnalysis
 * whose sourceQuotes appear verbatim in the .txt). Unknown uploads fall back to BUILT_IN_FIXTURE.
 */
export interface Fixture {
  name: string;
  text: string;
  analysis: LetterAnalysis | null;
}

export const DEFAULT_FIXTURES_DIR = resolve(
  fileURLToPath(new URL("../../../../samples", import.meta.url)),
);

export const BUILT_IN_FIXTURE: Fixture = {
  name: "built-in-finanzamt",
  text: [
    "Finanzamt Musterstadt",
    "Musterstraße 1, 12345 Musterstadt",
    "",
    "Frau Erika Beispiel",
    "Beispielweg 7, 12345 Musterstadt",
    "",
    "Musterstadt, 20.11.2026",
    "Steuernummer 21/815/08150",
    "",
    "Betreff: Erinnerung an die Abgabe der Einkommensteuererklärung 2025",
    "",
    "Sehr geehrte Frau Beispiel,",
    "nach unseren Unterlagen liegt Ihre Einkommensteuererklärung für 2025 noch nicht vor.",
    "Bitte reichen Sie die Erklärung bis spätestens 31.01.2027 ein.",
    "Wird die Frist nicht eingehalten, kann ein Verspätungszuschlag von mindestens 25,00 Euro je",
    "angefangenem Monat festgesetzt werden.",
    "",
    "Mit freundlichen Grüßen",
    "Ihr Finanzamt Musterstadt",
  ].join("\n"),
  analysis: {
    schemaVersion: "1.0",
    sender: { name: "Finanzamt Musterstadt", category: "TAX" },
    letterDate: "2026-11-20",
    referenceNumbers: [{ label: "Steuernummer", value: "[TAX_ID]" }],
    subjectDe: "Erinnerung an die Abgabe der Einkommensteuererklärung 2025",
    deadlines: [
      {
        date: "2027-01-31",
        description: "Submit the 2025 income tax return",
        isLegalDeadline: true,
        sourceQuote: "Bitte reichen Sie die Erklärung bis spätestens 31.01.2027 ein.",
      },
    ],
    amounts: [
      {
        amountCents: 2500,
        currency: "EUR",
        description: "Minimum late-filing surcharge per started month",
        direction: "INFORMATIONAL",
        sourceQuote: "Verspätungszuschlag von mindestens 25,00 Euro",
      },
    ],
    urgency: "MEDIUM",
    urgencyReason: "Legal filing deadline in about seven weeks; late filing triggers a surcharge.",
    actionItems: [
      {
        title: "File the 2025 income tax return via ELSTER",
        dueDate: "2027-01-31",
        required: true,
      },
    ],
    warnings: [],
  },
};

/** Strips the extension and a trailing "-photo"/"_photo" so the PDF and photo variants share a fixture. */
export function fixtureNameFor(originalName: string): string {
  return basename(originalName, extname(originalName)).replace(
    /[-_.](photo|scan|image|img|lowconf|fail)$/i,
    "",
  );
}

/** Fixture used for uploads whose name matches no sample (samples/README.md). */
export const DEFAULT_FIXTURE_NAME = "finanzamt-fabricated-01";

/** Resolves MOCK_FIXTURES_DIR; relative paths (e.g. "./samples") are relative to the repo root. */
export function resolveFixturesDir(configured: string | undefined): string {
  return configured ? resolve(DEFAULT_FIXTURES_DIR, "..", configured) : DEFAULT_FIXTURES_DIR;
}

export class FixtureStore {
  constructor(private readonly dir: string = DEFAULT_FIXTURES_DIR) {}

  /** The named sample, else the default sample, else the built-in letter. */
  forUpload(originalName: string): Fixture {
    return (
      this.byName(fixtureNameFor(originalName)) ??
      this.byName(DEFAULT_FIXTURE_NAME) ??
      BUILT_IN_FIXTURE
    );
  }

  byName(name: string): Fixture | null {
    if (!/^[\w.-]+$/.test(name)) return null; // no path traversal via file names
    const txt = join(this.dir, `${name}.txt`);
    if (!existsSync(txt)) return null;
    const json = join(this.dir, `${name}.expected.json`);
    return {
      name,
      text: readFileSync(txt, "utf8"),
      analysis: existsSync(json)
        ? (JSON.parse(readFileSync(json, "utf8")) as LetterAnalysis)
        : null,
    };
  }

  all(): Fixture[] {
    const names = existsSync(this.dir)
      ? readdirSync(this.dir)
          .filter((f) => f.endsWith(".txt"))
          .map((f) => f.slice(0, -4))
      : [];
    return [...names.flatMap((n) => this.byName(n) ?? []), BUILT_IN_FIXTURE];
  }
}
