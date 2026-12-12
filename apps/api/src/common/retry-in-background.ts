/**
 * Runs `task` without blocking the caller and keeps retrying with capped exponential backoff until it
 * succeeds or `stop()` is called. Used for startup work that depends on Redis/DB (docs/api.md: the API
 * must start even if a dependency is unreachable).
 */
export interface BackgroundRetry {
  stop(): void;
}

export function retryInBackground(
  task: () => Promise<unknown>,
  options: {
    onError: (err: unknown, attempt: number, nextDelayMs: number) => void;
    onSuccess?: (attempts: number) => void;
    initialDelayMs?: number;
    maxDelayMs?: number;
  },
): BackgroundRetry {
  const max = options.maxDelayMs ?? 30_000;
  let delay = options.initialDelayMs ?? 1_000;
  let attempt = 0;
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;

  const run = async (): Promise<void> => {
    attempt++;
    try {
      await task();
      if (!stopped) options.onSuccess?.(attempt);
    } catch (err) {
      if (stopped) return;
      options.onError(err, attempt, delay);
      timer = setTimeout(() => void run(), delay);
      timer.unref();
      delay = Math.min(delay * 2, max);
    }
  };
  void run();

  return {
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}
