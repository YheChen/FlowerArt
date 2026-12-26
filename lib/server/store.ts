import { isId } from "@/store/ids";

/** The program in store/ that keeps the short links. It can run on another computer, for example at home. */
export type Store = { url: string; secret: string; salt: string };

let warned = false;

/** The store for short links, or null when none is set up. Everything else works without it. */
export function getStore(): Store | null {
  const { STORE_URL: url, STORE_SECRET: secret, RATE_LIMIT_SALT: salt } = process.env;
  if (!url) return null;
  if (!secret || !salt) {
    if (!warned) console.error("Short links are off, because STORE_SECRET or RATE_LIMIT_SALT is not set.");
    warned = true;
    return null;
  }
  return { url, secret, salt };
}

async function ask(store: Store, path: string, seconds: number, body?: object): Promise<Response> {
  try {
    return await fetch(new URL(path, store.url), {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${store.secret}`,
        "Content-Type": "application/json",
        // Vercel puts the app to sleep between two visitors. A connection kept for later would be dead by then.
        Connection: "close",
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
      // The secret is for this address only.
      redirect: "error",
      signal: AbortSignal.timeout(seconds * 1000),
    });
  } catch (error) {
    // Says why, for example ECONNREFUSED. "fetch failed" alone does not help anybody.
    const { message, cause } = error as Error & { cause?: Error & { code?: string } };
    throw new Error(`The store does not answer: ${cause?.code ?? cause?.message ?? message}`);
  }
}

/** Whether the store answers right now. */
export async function isAwake(store: Store): Promise<boolean> {
  try {
    return (await ask(store, "/health", 3)).ok;
  } catch {
    return false;
  }
}

/** Stores an encoded bouquet and returns its id, or null when this visitor made too many in one hour. */
export async function saveBouquet(store: Store, key: string, payload: string): Promise<string | null> {
  const response = await ask(store, "/bouquets", 8, { key, payload });
  if (response.status === 429) return null;
  if (!response.ok) throw new Error(`The store answered ${response.status}`);
  const { id } = (await response.json()) as { id: string };
  return id;
}

/** The encoded bouquet behind a short link, or null when there is none. */
export async function loadBouquet(store: Store, id: string): Promise<string | null> {
  if (!isId(id)) return null;
  const response = await ask(store, `/bouquets/${id}`, 8);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The store answered ${response.status}`);
  const { payload } = (await response.json()) as { payload: string };
  return payload;
}
