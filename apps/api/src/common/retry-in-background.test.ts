import { afterEach, describe, expect, it, vi } from "vitest";
import { retryInBackground } from "./retry-in-background.js";

describe("retryInBackground", () => {
  afterEach(() => vi.useRealTimers());

  it("retries with backoff until the task succeeds, without blocking the caller", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const errors: number[] = [];
    let succeeded = 0;
    retryInBackground(
      async () => {
        calls++;
        if (calls < 3) throw new Error("down");
      },
      {
        onError: (_e, attempt) => errors.push(attempt),
        onSuccess: (a) => (succeeded = a),
        initialDelayMs: 10,
      },
    );
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(calls).toBe(3);
    expect(errors).toEqual([1, 2]);
    expect(succeeded).toBe(3);
  });

  it("stop() cancels pending retries", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const h = retryInBackground(
      async () => {
        calls++;
        throw new Error("down");
      },
      { onError: () => undefined, initialDelayMs: 10 },
    );
    await vi.advanceTimersByTimeAsync(15);
    h.stop();
    const seen = calls;
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toBe(seen);
  });
});
