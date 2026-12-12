import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_EXPLANATIONS } from "@/mocks/fixtures";
import { api } from "./client";
import { ApiRequestError, errorMessageKey, isSessionExpired } from "./errors";

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(body === null ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

afterEach(() => vi.restoreAllMocks());

describe("api client", () => {
  it("parses the docs/api.md error shape into ApiRequestError", async () => {
    mockFetch(409, { error: { code: "EMAIL_TAKEN", message: "taken" } });
    const err = await api
      .register({ email: "a@example.test", password: "0123456789" })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({ status: 409, code: "EMAIL_TAKEN" });
    expect(errorMessageKey(err)).toBe("EMAIL_TAKEN");
  });

  it("maps 422 TOO_MANY_PAGES and falls back by status for unknown codes", async () => {
    mockFetch(422, { error: { code: "TOO_MANY_PAGES", message: "pages" } });
    const err = await api
      .uploadLetter(new File(["x"], "a.pdf", { type: "application/pdf" }))
      .catch((e: unknown) => e);
    expect(errorMessageKey(err)).toBe("TOO_MANY_PAGES");
    expect(errorMessageKey(new ApiRequestError(429, "SOMETHING_NEW", "x"))).toBe("RATE_LIMITED");
    expect(errorMessageKey(new ApiRequestError(500, "HTTP_500", "x"))).toBe("INTERNAL_ERROR");
  });

  it("rejects responses that violate the shared schema", async () => {
    mockFetch(200, { id: "not-a-uuid", email: "x" });
    await expect(api.me()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("reports network failures as NETWORK_ERROR", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.me()).rejects.toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("distinguishes 202 GENERATING from a ready explanation", async () => {
    mockFetch(202, { status: "GENERATING" });
    await expect(api.getExplanation("id", "zh")).resolves.toEqual({ state: "generating" });
    vi.restoreAllMocks();
    mockFetch(200, SAMPLE_EXPLANATIONS.zh);
    await expect(api.getExplanation("id", "zh")).resolves.toMatchObject({ state: "ready" });
  });
});

describe("error codes from apps/api", () => {
  it.each([
    [400, "FILE_REQUIRED", "FILE_REQUIRED"],
    [409, "LETTER_NOT_READY", "LETTER_NOT_READY"],
    [500, "INTERNAL_ERROR", "INTERNAL_ERROR"],
    [404, "NOT_FOUND", "NOT_FOUND"],
    [404, "SOMETHING_NEW", "LETTER_NOT_FOUND"],
    [418, "TEAPOT", "UNKNOWN"],
  ])("%i %s -> %s", (status, code, key) => {
    expect(errorMessageKey(new ApiRequestError(status, code, "x"))).toBe(key);
  });

  it("treats 401 as session expiry except for wrong credentials", () => {
    expect(isSessionExpired(new ApiRequestError(401, "UNAUTHENTICATED", "x"))).toBe(true);
    expect(isSessionExpired(new ApiRequestError(401, "INVALID_CREDENTIALS", "x"))).toBe(false);
  });
});
