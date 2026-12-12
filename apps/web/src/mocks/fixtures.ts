import type { ExplainLang, LetterAnalysis, LetterExplanation } from "@amtsbrief/shared";

/**
 * FICTIONAL sample letter — no real personal data. Mirrors
 * samples/finanzamt-fabricated-01.{txt,expected.json} (branch chore/qa-infra) so the
 * mock, unit tests and Playwright speak about the same letter.
 */
export const SAMPLE_OCR_TEXT = `Finanzamt Musterstadt
Musterstraße 10
12345 Musterstadt

Herrn
Max Mustermann
Beispielweg 5
12345 Musterstadt

Steuernummer: 00/000/00000
Datum: 01.12.2026

Bescheid über Einkommensteuer 2025 – Aufforderung zur Zahlung

Sehr geehrter Herr Mustermann,

für das Jahr 2025 wurde Ihre Einkommensteuer festgesetzt.
Es ergibt sich eine Nachzahlung.

Zu zahlender Betrag: 1.234,56 EUR

Bitte überweisen Sie den Betrag bis spätestens 18.12.2026 auf das folgende Konto:
IBAN: DE00 1234 5678 9012 3456 78
Verwendungszweck: 00/000/00000 ESt 2025

Wird der Betrag nicht rechtzeitig gezahlt, können Säumniszuschläge entstehen.

Mit freundlichen Grüßen
Finanzamt Musterstadt

FICTIONAL SAMPLE – NOT A REAL DOCUMENT`;

export const SAMPLE_ANALYSIS: LetterAnalysis = {
  schemaVersion: "1.0",
  sender: { name: "Finanzamt Musterstadt", category: "TAX" },
  letterDate: "2026-12-01",
  referenceNumbers: [{ label: "Steuernummer", value: "00/000/00000" }],
  subjectDe: "Bescheid über Einkommensteuer 2025 – Aufforderung zur Zahlung",
  deadlines: [
    {
      date: "2026-12-18",
      description: "Pay the outstanding income tax",
      isLegalDeadline: true,
      sourceQuote: "bis spätestens 18.12.2026",
    },
  ],
  amounts: [
    {
      amountCents: 123456,
      currency: "EUR",
      description: "Income tax back payment for 2025",
      direction: "TO_PAY",
      sourceQuote: "Zu zahlender Betrag: 1.234,56 EUR",
    },
  ],
  urgency: "HIGH",
  urgencyReason: "Payment deadline is within 7 days of the reference date 2026-12-13.",
  actionItems: [
    { title: "Transfer 1.234,56 EUR to the Finanzamt", dueDate: "2026-12-18", required: true },
  ],
  warnings: [],
};

export const SAMPLE_EXPLANATIONS: Record<ExplainLang, LetterExplanation> = {
  en: {
    schemaVersion: "1.0",
    language: "en",
    summary:
      "Your tax office (Finanzamt Musterstadt) has calculated your income tax for 2025. You paid too little during the year, so you now owe a back payment of €1,234.56.",
    whatYouNeedToDo: [
      "Transfer €1,234.56 to the tax office's account by 18 December 2026.",
      "Use your tax number and 'ESt 2025' as the payment reference so the payment can be matched.",
      "Check the assessment. If you think it is wrong, you can file an objection (Einspruch).",
    ],
    consequencesIfIgnored:
      "If you pay late, the tax office can charge late-payment surcharges (Säumniszuschläge) of 1% of the amount per started month.",
    glossary: [
      {
        termDe: "Bescheid",
        explanation:
          "An official decision from an authority that is legally binding unless you object.",
      },
      { termDe: "Nachzahlung", explanation: "A back payment: money you still owe." },
      { termDe: "Säumniszuschlag", explanation: "A surcharge for paying a tax late." },
      {
        termDe: "Verwendungszweck",
        explanation: "The payment reference you enter in your bank transfer.",
      },
    ],
  },
  zh: {
    schemaVersion: "1.0",
    language: "zh",
    summary:
      "税务局（Finanzamt Musterstadt）已核定你 2025 年的所得税。你全年预缴的税款不足，因此需要补缴 1,234.56 欧元。",
    whatYouNeedToDo: [
      "在 2026 年 12 月 18 日之前，把 1,234.56 欧元转账到税务局的账户。",
      "转账备注请填写你的税号和 “ESt 2025”，方便税务局对账。",
      "核对税单内容；如果你认为有误，可以提出异议（Einspruch）。",
    ],
    consequencesIfIgnored:
      "如果逾期付款，税务局可以按每个开始的月份收取欠款金额 1% 的滞纳金（Säumniszuschläge）。",
    glossary: [
      { termDe: "Bescheid", explanation: "政府机构的正式决定，如不提出异议即具有法律效力。" },
      { termDe: "Nachzahlung", explanation: "补缴款，即你还欠的钱。" },
      { termDe: "Säumniszuschlag", explanation: "逾期缴税的滞纳金。" },
      { termDe: "Verwendungszweck", explanation: "银行转账时填写的付款用途/备注。" },
    ],
  },
  de_simple: {
    schemaVersion: "1.0",
    language: "de_simple",
    summary:
      "Das Finanzamt Musterstadt hat Ihre Einkommensteuer für 2025 berechnet. Sie haben zu wenig bezahlt. Sie müssen noch 1.234,56 Euro bezahlen.",
    whatYouNeedToDo: [
      "Überweisen Sie 1.234,56 Euro bis zum 18. Dezember 2026.",
      "Schreiben Sie Ihre Steuernummer und „ESt 2025“ in den Verwendungszweck.",
      "Prüfen Sie den Bescheid. Ist etwas falsch? Dann können Sie Einspruch einlegen.",
    ],
    consequencesIfIgnored:
      "Wenn Sie zu spät bezahlen, müssen Sie mehr Geld bezahlen (Säumniszuschläge).",
    glossary: [
      { termDe: "Bescheid", explanation: "Eine offizielle Entscheidung vom Amt." },
      { termDe: "Nachzahlung", explanation: "Geld, das Sie noch bezahlen müssen." },
      { termDe: "Säumniszuschlag", explanation: "Extra-Geld, wenn Sie zu spät bezahlen." },
      {
        termDe: "Verwendungszweck",
        explanation: "Der Text, den Sie bei der Überweisung eingeben.",
      },
    ],
  },
};

/** Rendered as the "original file" in mock mode. */
export function sampleLetterSvg(): string {
  const lines = SAMPLE_OCR_TEXT.split("\n");
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const text = lines
    .map(
      (line, i) =>
        `<text x="48" y="${64 + i * 22}" font-family="serif" font-size="16">${escape(line)}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="${120 + lines.length * 22}" viewBox="0 0 620 ${120 + lines.length * 22}"><rect width="100%" height="100%" fill="#fff"/>${text}</svg>`;
}
