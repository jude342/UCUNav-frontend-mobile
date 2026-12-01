const DEFAULT_TTL_MS = 60_000;

type Entry<T> = { expiresAt: number; promise: Promise<T> };
const entries = new Map<string, Entry<unknown>>();

export function cachedRequest<T>(key: string, request: () => Promise<T>, ttlMs = DEFAULT_TTL_MS): Promise<T> {
  const cached = entries.get(key) as Entry<T> | undefined;
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = request().catch((error) => {
    if (entries.get(key)?.promise === promise) entries.delete(key);
    throw error;
  });
  entries.set(key, { expiresAt: Date.now() + ttlMs, promise });
  return promise;
}

export function clearApiMemoryCache() {
  entries.clear();
}
