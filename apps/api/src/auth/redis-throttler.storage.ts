import { Logger, type OnModuleDestroy } from "@nestjs/common";
import type { ThrottlerStorage } from "@nestjs/throttler";
import { ThrottlerStorageService } from "@nestjs/throttler";
import { Redis } from "ioredis";

type Record_ = Awaited<ReturnType<ThrottlerStorage["increment"]>>;

// Fixed window counter per key. Returns [hits, msUntilWindowEnd, blocked(0/1), msUntilUnblock].
const SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
local blocked = 0
local blockTtl = 0
if hits > tonumber(ARGV[2]) then
  blocked = 1
  blockTtl = ttl
end
return {hits, ttl, blocked, blockTtl}
`;

/**
 * Rate-limit counters in Redis so limits hold across API replicas (review S4).
 * If Redis is unavailable or slow, falls back to the in-memory store so requests are still limited
 * per instance instead of failing.
 */
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly redis: Redis;
  private readonly memory = new ThrottlerStorageService();
  private warnedAt = 0;

  constructor(url: string) {
    this.redis = new Redis(url, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 1_000,
    });
    this.redis.on("error", () => undefined);
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<Record_> {
    try {
      if (this.redis.status === "wait" || this.redis.status === "end") await this.redis.connect();
      const res = (await Promise.race([
        this.redis.eval(SCRIPT, 1, `throttle:${throttlerName}:${key}`, String(ttl), String(limit)),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1_000).unref()),
      ])) as [number, number, number, number];
      const [hits, ms, blocked, blockMs] = res;
      return {
        totalHits: hits,
        timeToExpire: Math.ceil(ms / 1000),
        isBlocked: blocked === 1,
        timeToBlockExpire: Math.ceil(blockMs / 1000),
      };
    } catch (err) {
      if (Date.now() - this.warnedAt > 60_000) {
        this.warnedAt = Date.now();
        this.logger.warn(
          `redis unavailable for rate limiting, using in-memory counters: ${err instanceof Error ? err.name : "error"}`,
        );
      }
      return this.memory.increment(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
    this.memory.onApplicationShutdown();
  }
}
