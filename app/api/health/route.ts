import { connection } from "next/server";
import { getStore, isAwake } from "@/lib/server/store";

/** Says whether short links work right now. The app itself is fine without them, so "ok" does not depend on it. */
export async function GET(): Promise<Response> {
  // The answer belongs to the running server and not to the build.
  await connection();
  const store = getStore();
  const shortLinks = store !== null && (await isAwake(store));
  return Response.json({ ok: true, shortLinks }, { headers: { "Cache-Control": "no-store" } });
}
