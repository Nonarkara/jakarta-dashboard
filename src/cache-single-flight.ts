/**
 * Single-flight cache helper — prevents stampedes when multiple requests
 * arrive for the same key during a cold start or cache expiry.
 *
 * Usage:
 *   const { cached, inFlight } = createSingleFlightCache();
 *   const response = await cached(key, async () => { ...fetch upstream... });
 */
export interface SingleFlightCache {
  /**
   * Get or compute a cached value. Only one invocation of `fetcher` runs
   * per key at a time; concurrent callers await the same promise.
   */
  cached<T>(key: string, fetcher: () => Promise<T>): Promise<T>;

  /**
   * Current in-flight count for a key (for observability / tests).
   */
  inFlight(key: string): number;

  /**
   * Clear all in-flight promises (for tests).
   */
  clear(): void;
}

const inFlight = new Map<string, Promise<unknown>>();

export function createSingleFlightCache(): SingleFlightCache {
  return {
    async cached<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
      const existing = inFlight.get(key);
      if (existing) {
        return existing as Promise<T>;
      }
      const promise = fetcher().finally(() => {
        inFlight.delete(key);
      });
      inFlight.set(key, promise);
      return promise as Promise<T>;
    },
    inFlight(key: string): number {
      return inFlight.has(key) ? 1 : 0;
    },
    clear(): void {
      inFlight.clear();
    },
  };
}

/**
 * A global single-flight cache for the worker. In a Cloudflare Worker
 * each isolate is short-lived, so this map self-limits.
 */
export const globalSingleFlight = createSingleFlightCache();