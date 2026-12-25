import postgres from "postgres";

/** Creates the tables for short links. It is safe to run this again at any time. */

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Only short links need it, everything else works without a database.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, connect_timeout: 10, onnotice: false });
try {
  await sql`
    create table if not exists bouquets (
      id text primary key,
      payload text not null check (length(payload) <= 4096),
      created_at timestamptz not null default now()
    )
  `;
  await sql`
    create table if not exists rate_limits (
      key text not null,
      window_start timestamptz not null,
      count int not null,
      primary key (key, window_start)
    )
  `;
  console.log("The tables for short links are ready.");
} catch (error) {
  console.error("The tables could not be created:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
