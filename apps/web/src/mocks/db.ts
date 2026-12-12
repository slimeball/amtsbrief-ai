import type {
  ExplainLang,
  LetterDetailDto,
  LetterStatus,
  UiLocale,
  UserDto,
} from "@amtsbrief/shared";
import { SAMPLE_ANALYSIS, SAMPLE_OCR_TEXT } from "./fixtures";

/** Simulated processing timeline (ms after upload). */
export const TIMELINE = { ocr: 1500, analyzing: 4000, ready: 7000 } as const;
export const EXPLANATION_DELAY_MS = 1500;

export type MockUser = UserDto & { password: string };
export type MockLetter = {
  id: string;
  ownerId: string;
  originalName: string;
  mimeType: string;
  createdAt: string;
  /** "fail" simulates an OCR failure (file name contains "fail"). */
  outcome: "ok" | "fail";
  explanationRequestedAt: Partial<Record<ExplainLang, number>>;
};
type MockState = {
  users: MockUser[];
  sessionUserId: string | null;
  letters: MockLetter[];
  loginFailures: Record<string, number[]>;
};

const STORAGE_KEY = "amtsbrief.mock-db.v1";
export const DEMO_USER = { email: "demo@example.com", password: "demo-password" } as const;

function seed(): MockState {
  const demoId = "00000000-0000-4000-8000-000000000001";
  return {
    users: [
      {
        id: demoId,
        email: DEMO_USER.email,
        password: DEMO_USER.password,
        uiLocale: "en",
        createdAt: "2026-12-01T09:00:00.000Z",
      },
    ],
    sessionUserId: null,
    loginFailures: {},
    letters: [
      {
        id: "00000000-0000-4000-8000-0000000000a1",
        ownerId: demoId,
        originalName: "finanzamt-fabricated-01.pdf",
        mimeType: "application/pdf",
        createdAt: "2026-12-02T08:30:00.000Z",
        outcome: "ok",
        explanationRequestedAt: { en: 0 },
      },
    ],
  };
}

let memory: MockState | null = null;

/** State lives in localStorage so it survives reloads (the MSW handlers run in the page). */
export function load(): MockState {
  if (memory) return memory;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    memory = raw ? (JSON.parse(raw) as MockState) : seed();
  } catch {
    memory = seed();
  }
  return memory;
}

export function save(state: MockState): void {
  memory = state;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable (private mode / tests): keep in memory only.
  }
}

export function resetMockDb(): void {
  memory = seed();
  save(memory);
}

export function statusAt(letter: MockLetter, now: number): LetterStatus {
  const elapsed = now - Date.parse(letter.createdAt);
  if (elapsed < TIMELINE.ocr) return "UPLOADED";
  if (elapsed < TIMELINE.analyzing) return "OCR_PROCESSING";
  if (letter.outcome === "fail") return "FAILED";
  if (elapsed < TIMELINE.ready) return "ANALYZING";
  return "READY";
}

export function toDetail(letter: MockLetter, now: number): LetterDetailDto {
  const status = statusAt(letter, now);
  const ready = status === "READY";
  const ocrDone = status === "ANALYZING" || ready;
  return {
    id: letter.id,
    status,
    originalName: letter.originalName,
    senderName: ready ? SAMPLE_ANALYSIS.sender.name : null,
    category: ready ? SAMPLE_ANALYSIS.sender.category : null,
    urgency: ready ? SAMPLE_ANALYSIS.urgency : null,
    nextDeadline: ready ? (SAMPLE_ANALYSIS.deadlines[0]?.date ?? null) : null,
    createdAt: letter.createdAt,
    failureReason: status === "FAILED" ? "OCR failed: no readable text found (mock)" : null,
    mimeType: letter.mimeType,
    pageCount: 1,
    ocrText: ocrDone ? SAMPLE_OCR_TEXT : null,
    ocrConfidence: ocrDone ? 91.4 : null,
    analysis: ready ? SAMPLE_ANALYSIS : null,
  };
}

export function publicUser(user: MockUser): UserDto {
  return {
    id: user.id,
    email: user.email,
    uiLocale: user.uiLocale as UiLocale,
    createdAt: user.createdAt,
  };
}
