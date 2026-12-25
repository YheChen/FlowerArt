import type { Sql } from "postgres";
import { createId, isId } from "./ids";

/** Stores an encoded bouquet and returns the name of its short link. */
export async function saveBouquet(sql: Sql, payload: string): Promise<string> {
  const id = createId();
  await sql`insert into bouquets (id, payload) values (${id}, ${payload})`;
  return id;
}

/** The encoded bouquet behind a short link, or null when there is none. */
export async function loadBouquet(sql: Sql, id: string): Promise<string | null> {
  if (!isId(id)) return null;
  const [row] = await sql<{ payload: string }[]>`select payload from bouquets where id = ${id}`;
  return row?.payload ?? null;
}
