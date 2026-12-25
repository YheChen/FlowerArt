import postgres, { type Sql } from "postgres";

let client: { url: string; sql: Sql } | null = null;
let warned = false;

/** The database for short links, or null when none is set up. Everything else works without it. */
export function getDb(): Sql | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!process.env.RATE_LIMIT_SALT) {
    if (!warned) console.error("Short links are off, because RATE_LIMIT_SALT is not set.");
    warned = true;
    return null;
  }
  if (client?.url !== url) {
    const sql = postgres(url, {
      idle_timeout: 20,
      connect_timeout: 10,
      query_timeout: 10,
      // Works behind every connection pooler, at the price of one more round trip.
      prepare: false,
    });
    client = { url, sql };
  }
  return client.sql;
}
