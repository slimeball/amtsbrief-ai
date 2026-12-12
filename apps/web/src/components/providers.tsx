"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { ApiRequestError, isSessionExpired } from "@/lib/api/errors";
import { queryKeys } from "@/lib/api/queries";

function makeQueryClient() {
  // UNAUTHENTICATED anywhere => mark the user signed out; <RequireAuth> then redirects to /login.
  const onError = (error: unknown) => {
    if (isSessionExpired(error)) client.setQueryData(queryKeys.me, null);
  };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        // Client errors (4xx) are final; retry only network/5xx failures.
        retry: (count, error) =>
          !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) &&
          count < 2,
      },
    },
  });
  return client;
}

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

/**
 * NEXT_PUBLIC_API_MOCKING is inlined at build time, so without it the condition below is the
 * constant `false` and the bundler drops the dynamic import: the MSW mock, its fixtures and the
 * demo credentials never reach a normal production build.
 */
function startMocking(): Promise<void> {
  if (process.env.NEXT_PUBLIC_API_MOCKING === "enabled") {
    return import("@/mocks/browser").then(({ startMockWorker }) => startMockWorker());
  }
  return Promise.resolve();
}

/** Holds rendering until the MSW worker intercepts requests (only when mocking is enabled). */
function MockGate({ children }: { children: ReactNode }) {
  const t = useTranslations("Common");
  const [ready, setReady] = useState(!MOCKING_ENABLED);

  useEffect(() => {
    if (!MOCKING_ENABLED) return;
    let cancelled = false;
    void startMocking().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {t("loading")}
      </p>
    );
  }
  return (
    <>
      {MOCKING_ENABLED && (
        <p className="bg-amber-100 px-4 py-1.5 text-center text-sm text-amber-950">
          {t("mockBanner")}
        </p>
      )}
      {children}
    </>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <MockGate>{children}</MockGate>
    </QueryClientProvider>
  );
}
