import {
  ApiError,
  GeneratingResponse,
  LetterDetailDto,
  LetterExplanationSchema,
  LetterListResponse,
  LetterSummaryDto,
  UserDto,
  type ExplainLang,
  type LetterExplanation,
  type UiLocale,
} from "@amtsbrief/shared";
import { z, type ZodType } from "zod";
import { ApiRequestError } from "./errors";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api/v1";

type RequestOptions<T> = {
  method?: "GET" | "POST" | "DELETE";
  body?: BodyInit | object;
  schema?: ZodType<T>;
  signal?: AbortSignal;
};

async function parseError(res: Response): Promise<ApiRequestError> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // Non-JSON error body (e.g. proxy error page) — fall back to the status.
  }
  const parsed = ApiError.safeParse(payload);
  if (parsed.success) {
    const { code, message, details } = parsed.data.error;
    return new ApiRequestError(res.status, code, message, details);
  }
  return new ApiRequestError(res.status, `HTTP_${res.status}`, res.statusText || "Request failed");
}

/** Low-level fetch wrapper: cookies included, JSON in/out, zod-validated responses. */
export async function apiRequest<T = void>(
  path: string,
  options: RequestOptions<T> = {},
): Promise<{ status: number; data: T }> {
  const { method = "GET", body, schema, signal } = options;
  const isRawBody = body instanceof FormData || typeof body === "string" || body instanceof Blob;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined && !isRawBody) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: "include",
      headers,
      body: body === undefined ? undefined : isRawBody ? (body as BodyInit) : JSON.stringify(body),
      signal: signal ?? null,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ApiRequestError(0, "NETWORK_ERROR", "Network request failed");
  }

  if (!res.ok) throw await parseError(res);
  if (res.status === 204 || !schema) return { status: res.status, data: undefined as T };

  const json: unknown = await res.json().catch(() => null);
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new ApiRequestError(
      res.status,
      "INVALID_RESPONSE",
      "Response did not match the API contract",
      {
        issues: result.error.issues,
      },
    );
  }
  return { status: res.status, data: result.data };
}

// 200 LetterExplanation or 202 GeneratingResponse (docs/api.md), both from @amtsbrief/shared.
const ExplanationResponse = z.union([LetterExplanationSchema, GeneratingResponse]);

export type ExplanationResult =
  { state: "ready"; explanation: LetterExplanation } | { state: "generating" };

export const api = {
  register: (input: { email: string; password: string; uiLocale?: UiLocale }) =>
    apiRequest("/auth/register", { method: "POST", body: input, schema: UserDto }).then(
      (r) => r.data,
    ),
  login: (input: { email: string; password: string }) =>
    apiRequest("/auth/login", { method: "POST", body: input, schema: UserDto }).then((r) => r.data),
  logout: () => apiRequest("/auth/logout", { method: "POST" }).then(() => undefined),
  me: (signal?: AbortSignal) =>
    apiRequest("/auth/me", { schema: UserDto, ...(signal ? { signal } : {}) }).then((r) => r.data),

  listLetters: (params: { cursor?: string | null; limit?: number } = {}, signal?: AbortSignal) => {
    const qs = new URLSearchParams();
    if (params.cursor) qs.set("cursor", params.cursor);
    if (params.limit) qs.set("limit", String(params.limit));
    const query = qs.toString();
    return apiRequest(`/letters${query ? `?${query}` : ""}`, {
      schema: LetterListResponse,
      ...(signal ? { signal } : {}),
    }).then((r) => r.data);
  },
  getLetter: (id: string, signal?: AbortSignal) =>
    apiRequest(`/letters/${encodeURIComponent(id)}`, {
      schema: LetterDetailDto,
      ...(signal ? { signal } : {}),
    }).then((r) => r.data),
  uploadLetter: (file: File, explainLang?: ExplainLang) => {
    const form = new FormData();
    form.append("file", file);
    if (explainLang) form.append("explainLang", explainLang);
    return apiRequest("/letters", { method: "POST", body: form, schema: LetterSummaryDto }).then(
      (r) => r.data,
    );
  },
  getExplanation: async (
    id: string,
    lang: ExplainLang,
    signal?: AbortSignal,
  ): Promise<ExplanationResult> => {
    const { data } = await apiRequest(`/letters/${encodeURIComponent(id)}/explanations/${lang}`, {
      schema: ExplanationResponse,
      ...(signal ? { signal } : {}),
    });
    return "summary" in data ? { state: "ready", explanation: data } : { state: "generating" };
  },
  deleteLetter: (id: string) =>
    apiRequest(`/letters/${encodeURIComponent(id)}`, { method: "DELETE" }).then(() => undefined),
  /**
   * Always the API endpoint, never a resolved presigned URL: every load/click hits
   * GET /letters/:id/file and follows a fresh 302, so the 5-minute TTL cannot expire on us.
   */
  letterFileUrl: (id: string) => `${API_BASE_URL}/letters/${encodeURIComponent(id)}/file`,
};
