import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_EXPLANATIONS } from "@/mocks/fixtures";
import { letterDetail } from "@/test/factories";
import { api } from "./client";
import { ApiRequestError } from "./errors";
import {
  EXPLANATION_POLL_INTERVAL_MS,
  LETTER_POLL_INTERVAL_MS,
  useExplanation,
  useLetter,
} from "./queries";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Advances fake time inside act() so timers and promise callbacks run. */
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

/**
 * React Query hands query results to React in a batched setTimeout; 1 ms of fake time lets the
 * hook result catch up. Tests therefore advance `interval - 1` after each settle.
 */
const settle = () => advance(1);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useLetter polling (docs/api.md: every 2 s until READY/FAILED)", () => {
  it("polls through UPLOADED → OCR_PROCESSING → ANALYZING and stops at READY", async () => {
    const spy = vi
      .spyOn(api, "getLetter")
      .mockResolvedValueOnce(letterDetail("UPLOADED"))
      .mockResolvedValueOnce(letterDetail("OCR_PROCESSING"))
      .mockResolvedValueOnce(letterDetail("ANALYZING"))
      .mockResolvedValue(letterDetail("READY"));
    const { result } = renderHook(() => useLetter("id"), { wrapper });

    await advance(0);
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.current.data?.status).toBe("UPLOADED");

    // Nothing before the 2 s mark…
    await advance(LETTER_POLL_INTERVAL_MS - 3);
    expect(spy).toHaveBeenCalledTimes(1);
    // …and exactly one more request right at it.
    await advance(2);
    expect(spy).toHaveBeenCalledTimes(2);
    await settle();
    expect(result.current.data?.status).toBe("OCR_PROCESSING");

    await advance(LETTER_POLL_INTERVAL_MS - 1);
    await settle();
    expect(result.current.data?.status).toBe("ANALYZING");
    await advance(LETTER_POLL_INTERVAL_MS - 1);
    await settle();
    expect(result.current.data?.status).toBe("READY");

    const callsAtReady = spy.mock.calls.length;
    await advance(LETTER_POLL_INTERVAL_MS * 5);
    expect(spy).toHaveBeenCalledTimes(callsAtReady);
  });

  it("stops polling on FAILED", async () => {
    const spy = vi
      .spyOn(api, "getLetter")
      .mockResolvedValueOnce(letterDetail("OCR_PROCESSING"))
      .mockResolvedValue(letterDetail("FAILED", { failureReason: "OCR_FAILED" }));
    const { result } = renderHook(() => useLetter("id"), { wrapper });
    await advance(0);
    await settle();
    await advance(LETTER_POLL_INTERVAL_MS - 1);
    await settle();
    expect(result.current.data?.status).toBe("FAILED");
    const calls = spy.mock.calls.length;
    await advance(LETTER_POLL_INTERVAL_MS * 5);
    expect(spy).toHaveBeenCalledTimes(calls);
  });
});

describe("useExplanation (202 GENERATING / 409 LETTER_NOT_READY)", () => {
  it("keeps polling while the API answers 202 and stops once the explanation arrives", async () => {
    const spy = vi
      .spyOn(api, "getExplanation")
      .mockResolvedValueOnce({ state: "generating" })
      .mockResolvedValueOnce({ state: "generating" })
      .mockResolvedValue({ state: "ready", explanation: SAMPLE_EXPLANATIONS.zh });
    const { result } = renderHook(() => useExplanation("id", "zh", true), { wrapper });

    await advance(0);
    await settle();
    expect(result.current.data).toEqual({ state: "generating" });
    await advance(EXPLANATION_POLL_INTERVAL_MS - 1);
    await settle();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual({ state: "generating" });
    await advance(EXPLANATION_POLL_INTERVAL_MS - 1);
    await settle();
    expect(result.current.data?.state).toBe("ready");

    const calls = spy.mock.calls.length;
    await advance(EXPLANATION_POLL_INTERVAL_MS * 5);
    expect(spy).toHaveBeenCalledTimes(calls);
  });

  it("does not poll after 409 LETTER_NOT_READY", async () => {
    const spy = vi
      .spyOn(api, "getExplanation")
      .mockRejectedValue(new ApiRequestError(409, "LETTER_NOT_READY", "failed"));
    const { result } = renderHook(() => useExplanation("id", "en", true), { wrapper });
    await advance(EXPLANATION_POLL_INTERVAL_MS * 5);
    expect(result.current.isError).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
