import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { RedisThrottlerStorage } from "./redis-throttler.storage.js";

const PORT = 6394; // throw-away Redis, never the shared 6379
let proc: ChildProcess | undefined;
const hasRedis = await new Promise<boolean>((res) => {
  const c = spawn("redis-server", ["--version"]);
  c.on("error", () => res(false));
  c.on("exit", (code) => res(code === 0));
});

describe.skipIf(!hasRedis)("RedisThrottlerStorage (review S4)", () => {
  beforeAll(async () => {
    proc = spawn("redis-server", [
      "--port",
      String(PORT),
      "--bind",
      "127.0.0.1",
      "--save",
      "",
      "--appendonly",
      "no",
    ]);
    await new Promise((r) => setTimeout(r, 800));
  });
  afterAll(() => proc?.kill());

  it("shares counters through Redis and blocks above the limit", async () => {
    const a = new RedisThrottlerStorage(`redis://127.0.0.1:${PORT}`);
    const b = new RedisThrottlerStorage(`redis://127.0.0.1:${PORT}`);
    const key = "k" + Math.random();
    await a.increment(key, 60_000, 2, 60_000, "default");
    await b.increment(key, 60_000, 2, 60_000, "default");
    const third = await a.increment(key, 60_000, 2, 60_000, "default");
    expect(third.totalHits).toBe(3);
    expect(third.isBlocked).toBe(true);
    a.onModuleDestroy();
    b.onModuleDestroy();
  });

  it("falls back to in-memory counters when Redis is unreachable", async () => {
    const s = new RedisThrottlerStorage("redis://127.0.0.1:6395");
    const key = "down" + Math.random();
    expect((await s.increment(key, 60_000, 1, 60_000, "default")).totalHits).toBe(1);
    const second = await s.increment(key, 60_000, 1, 60_000, "default");
    expect(second.totalHits).toBe(2);
    expect(second.isBlocked).toBe(true);
    s.onModuleDestroy();
  });
});
