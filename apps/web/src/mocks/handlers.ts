import {
  ExplainLang,
  LoginRequest,
  RegisterRequest,
  UPLOAD_LIMITS,
  type LetterSummaryDto,
} from "@amtsbrief/shared";
import { HttpResponse, delay, http } from "msw";
import { API_BASE_URL } from "@/lib/api/client";
import { EXPLANATION_DELAY_MS, load, publicUser, save, toDetail, type MockLetter } from "./db";
import { SAMPLE_EXPLANATIONS, sampleLetterSvg } from "./fixtures";

/** In-browser implementation of docs/api.md. Error codes not named in the doc are marked "mock-assumed". */
const base = API_BASE_URL.replace(/\/$/, "");

function error(status: number, code: string, message: string, details?: Record<string, unknown>) {
  return HttpResponse.json(
    { error: { code, message, ...(details ? { details } : {}) } },
    { status },
  );
}

function currentUser() {
  const state = load();
  return state.users.find((u) => u.id === state.sessionUserId) ?? null;
}

const unauthenticated = () => error(401, "UNAUTHENTICATED", "Sign in required"); // mock-assumed code
const notFound = () => error(404, "LETTER_NOT_FOUND", "Letter not found");

function ownLetter(id: string): MockLetter | null {
  const user = currentUser();
  if (!user) return null;
  return load().letters.find((l) => l.id === id && l.ownerId === user.id) ?? null;
}

function toSummary(letter: MockLetter, now: number): LetterSummaryDto {
  const {
    failureReason: _f,
    mimeType: _m,
    pageCount: _p,
    ocrText: _o,
    ocrConfidence: _c,
    analysis: _a,
    ...summary
  } = toDetail(letter, now);
  return summary;
}

export const handlers = [
  http.post(`${base}/auth/register`, async ({ request }) => {
    await delay(300);
    const parsed = RegisterRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return error(400, "VALIDATION_ERROR", "Invalid input", { issues: parsed.error.issues }); // mock-assumed code
    const state = load();
    const email = parsed.data.email.toLowerCase();
    if (state.users.some((u) => u.email === email))
      return error(409, "EMAIL_TAKEN", "Email already registered");
    const user = {
      id: crypto.randomUUID(),
      email,
      password: parsed.data.password,
      uiLocale: parsed.data.uiLocale ?? "en",
      createdAt: new Date().toISOString(),
    };
    save({ ...state, users: [...state.users, user], sessionUserId: user.id });
    return HttpResponse.json(publicUser(user), { status: 201 });
  }),

  http.post(`${base}/auth/login`, async ({ request }) => {
    await delay(300);
    const parsed = LoginRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return error(400, "VALIDATION_ERROR", "Invalid input"); // mock-assumed code
    const state = load();
    const email = parsed.data.email.toLowerCase();
    const now = Date.now();
    const recent = (state.loginFailures[email] ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 5) return error(429, "RATE_LIMITED", "Too many attempts"); // mock-assumed code
    const user = state.users.find((u) => u.email === email && u.password === parsed.data.password);
    if (!user) {
      save({ ...state, loginFailures: { ...state.loginFailures, [email]: [...recent, now] } });
      return error(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
    }
    save({
      ...state,
      sessionUserId: user.id,
      loginFailures: { ...state.loginFailures, [email]: [] },
    });
    return HttpResponse.json(publicUser(user));
  }),

  http.post(`${base}/auth/logout`, () => {
    save({ ...load(), sessionUserId: null });
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${base}/auth/me`, () => {
    const user = currentUser();
    return user ? HttpResponse.json(publicUser(user)) : unauthenticated();
  }),

  http.get(`${base}/letters`, ({ request }) => {
    const user = currentUser();
    if (!user) return unauthenticated();
    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 20) || 20, 100);
    const offset = Number(url.searchParams.get("cursor") ?? 0) || 0;
    const now = Date.now();
    const all = load()
      .letters.filter((l) => l.ownerId === user.id)
      .map((l) => toSummary(l, now))
      // nextDeadline asc nulls last, then createdAt desc (docs/api.md)
      .sort((a, b) => {
        if (a.nextDeadline !== b.nextDeadline) {
          if (a.nextDeadline === null) return 1;
          if (b.nextDeadline === null) return -1;
          return a.nextDeadline.localeCompare(b.nextDeadline);
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
    const items = all.slice(offset, offset + limit);
    const nextCursor = offset + limit < all.length ? String(offset + limit) : null;
    return HttpResponse.json({ items, nextCursor });
  }),

  http.post(`${base}/letters`, async ({ request }) => {
    const user = currentUser();
    if (!user) return unauthenticated();
    await delay(400);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return error(400, "FILE_REQUIRED", "Field 'file' is required");
    if (file.size > UPLOAD_LIMITS.maxBytes)
      return error(413, "FILE_TOO_LARGE", "File exceeds 10 MB");
    const allowed: readonly string[] = UPLOAD_LIMITS.mimeTypes;
    const emptyTypeHeic = file.type === "" && /\.(heic|heif)$/i.test(file.name);
    if (!allowed.includes(file.type) && !emptyTypeHeic)
      return error(415, "UNSUPPORTED_TYPE", "Unsupported file type");
    // A file name containing "unavailable" simulates 503 SERVICE_UNAVAILABLE (dependency down).
    if (/unavailable/i.test(file.name)) {
      return error(503, "SERVICE_UNAVAILABLE", "Service temporarily unavailable");
    }
    // The mock cannot count pages; a file name containing "too-many-pages" simulates the 422.
    if (/too-many-pages/i.test(file.name)) {
      return error(422, "TOO_MANY_PAGES", "Document has more than 5 pages", {
        maxPages: UPLOAD_LIMITS.maxPages,
      });
    }
    const explainLang = ExplainLang.safeParse(form.get("explainLang"));
    const letter: MockLetter = {
      id: crypto.randomUUID(),
      ownerId: user.id,
      originalName: file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120),
      mimeType: emptyTypeHeic ? "image/heic" : file.type,
      createdAt: new Date().toISOString(),
      outcome: /fail/i.test(file.name) ? "fail" : "ok",
      explanationRequestedAt: explainLang.success ? { [explainLang.data]: Date.now() } : {},
    };
    const state = load();
    save({ ...state, letters: [...state.letters, letter] });
    return HttpResponse.json(toSummary(letter, Date.now()), { status: 201 });
  }),

  http.get(`${base}/letters/:id`, ({ params }) => {
    if (!currentUser()) return unauthenticated();
    const letter = ownLetter(String(params.id));
    return letter ? HttpResponse.json(toDetail(letter, Date.now())) : notFound();
  }),

  http.get(`${base}/letters/:id/file`, ({ params }) => {
    if (!currentUser()) return unauthenticated();
    if (!ownLetter(String(params.id))) return notFound();
    // The real API answers 302 to a presigned URL; the mock serves the fabricated letter directly.
    return new HttpResponse(sampleLetterSvg(), { headers: { "Content-Type": "image/svg+xml" } });
  }),

  http.get(`${base}/letters/:id/explanations/:lang`, ({ params }) => {
    if (!currentUser()) return unauthenticated();
    const letter = ownLetter(String(params.id));
    const lang = ExplainLang.safeParse(params.lang);
    if (!letter || !lang.success) return notFound();
    const status = toDetail(letter, Date.now()).status;
    if (status === "FAILED") return error(409, "LETTER_NOT_READY", "Letter processing failed");
    if (status !== "READY") return HttpResponse.json({ status: "GENERATING" }, { status: 202 });
    const state = load();
    const requestedAt = letter.explanationRequestedAt[lang.data];
    if (requestedAt === undefined) {
      const updated = {
        ...letter,
        explanationRequestedAt: { ...letter.explanationRequestedAt, [lang.data]: Date.now() },
      };
      save({ ...state, letters: state.letters.map((l) => (l.id === letter.id ? updated : l)) });
      return HttpResponse.json({ status: "GENERATING" }, { status: 202 });
    }
    if (Date.now() - requestedAt < EXPLANATION_DELAY_MS)
      return HttpResponse.json({ status: "GENERATING" }, { status: 202 });
    return HttpResponse.json(SAMPLE_EXPLANATIONS[lang.data]);
  }),

  http.delete(`${base}/letters/:id`, ({ params }) => {
    if (!currentUser()) return unauthenticated();
    const letter = ownLetter(String(params.id));
    if (!letter) return notFound();
    const state = load();
    save({ ...state, letters: state.letters.filter((l) => l.id !== letter.id) });
    return new HttpResponse(null, { status: 204 });
  }),
];
