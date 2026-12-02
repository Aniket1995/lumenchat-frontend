/**
 * Shared TanStack Query v5 client instance for LumenChat.
 *
 * Exported as a singleton so both `App.tsx` (`QueryClientProvider`) and
 * `api/client.ts` / `api/auth.ts` (401/logout cache clearing) operate on the
 * exact same cache instance.
 */

import { QueryClient } from "@tanstack/react-query";

const NON_RETRYABLE_HTTP_STATUSES = new Set([400, 401, 403, 404, 409, 422, 429]);

function extractHttpStatus(error: unknown): number | null {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status: unknown }).status;
    if (typeof status === "number") {
      return status;
    }
  }
  return null;
}

/** Shared QueryClient used across React components and API lifecycle hooks. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const status = extractHttpStatus(error);
        // WHY: Client/auth/rate-limit errors are deterministic and must fail fast
        // rather than amplifying 401 redirects or 429 rate-limit hits.
        if (status !== null && NON_RETRYABLE_HTTP_STATUSES.has(status)) {
          return false;
        }
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});
