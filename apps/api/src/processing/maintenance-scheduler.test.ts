import { afterEach, describe, expect, it, vi } from "vitest";
import type { Queue } from "bullmq";
import { MaintenanceProcessor } from "./processors.js";
import type { RetentionService } from "./retention.service.js";

describe("MaintenanceProcessor retention schedule (review S5)", () => {
  afterEach(() => vi.useRealTimers());

  it("registers the purge as a job scheduler at 03:00 Europe/Berlin, idempotently", async () => {
    const upsert = vi.fn().mockResolvedValue({});
    const p = new MaintenanceProcessor(
      {} as RetentionService,
      { upsertJobScheduler: upsert } as unknown as Queue,
    );
    p.onModuleInit();
    await vi.waitFor(() => expect(upsert).toHaveBeenCalled());
    p.onModuleInit();
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
    for (const call of upsert.mock.calls) {
      expect(call).toEqual([
        "purge-failed-letters",
        { pattern: "0 3 * * *", tz: "Europe/Berlin" },
        { name: "purge-failed" },
      ]);
    }
    p.onModuleDestroy();
  });

  it("does not block startup and keeps retrying while Redis is unreachable", async () => {
    vi.useFakeTimers();
    const upsert = vi.fn(() => new Promise(() => undefined)); // queued forever while Redis is down
    const p = new MaintenanceProcessor(
      {} as RetentionService,
      { upsertJobScheduler: upsert } as unknown as Queue,
    );
    expect(p.onModuleInit()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(upsert.mock.calls.length).toBeGreaterThanOrEqual(2);
    upsert.mockImplementation(() => Promise.resolve({}));
    await vi.advanceTimersByTimeAsync(60_000);
    p.onModuleDestroy();
  });

  it("runs the purge when the scheduled job fires", async () => {
    const purgeFailed = vi.fn().mockResolvedValue(0);
    const p = new MaintenanceProcessor({ purgeFailed } as unknown as RetentionService, {} as Queue);
    await p.process({ name: "purge-failed" } as never);
    expect(purgeFailed).toHaveBeenCalledOnce();
  });
});
