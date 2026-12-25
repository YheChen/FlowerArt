import { connection } from "next/server";
import { getDb } from "@/lib/server/db";

/** Says whether short links are set up. It does not ask the database, because the app works without one. */
export async function GET(): Promise<Response> {
  // The answer belongs to the running server and not to the build.
  await connection();
  return Response.json({ ok: true, shortLinks: getDb() !== null }, { headers: { "Cache-Control": "no-store" } });
}
