import * as z from "zod/mini";
import { MAX_ENCODED, decode, encode } from "@/lib/bouquet/codec";
import { saveBouquet } from "@/lib/server/bouquets";
import { getDb } from "@/lib/server/db";
import { clientKey, secondsLeft, takeTurn } from "@/lib/server/rateLimit";

const bodySchema = z.object({ payload: z.string().check(z.maxLength(MAX_ENCODED)) });
/** Room for the payload and the JSON around it. */
const MAX_BODY = MAX_ENCODED + 64;

function refuse(status: number, error: string, headers?: Record<string, string>): Response {
  return Response.json({ error }, { status, headers });
}

/** Reads the body, but stops as soon as it is longer than any bouquet. */
async function readBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += decoder.decode(value, { stream: true });
    if (text.length > MAX_BODY) {
      await reader.cancel();
      return null;
    }
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Stores a bouquet for a short link. */
export async function POST(request: Request): Promise<Response> {
  const db = getDb();
  if (!db) return refuse(503, "Short links are not set up on this server.");
  // Other websites cannot send this type without asking first, so they cannot use up a visitor's budget.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return refuse(415, "Send JSON.");

  const text = await readBody(request);
  if (text === null) return refuse(413, "This is too long for a bouquet.");
  const body = bodySchema.safeParse(parseJson(text));
  if (!body.success) return refuse(400, "Send { payload } with the part of a long link after the #.");
  const result = decode(body.data.payload);
  if (!result.ok) return refuse(400, "This is not a bouquet.");

  try {
    const key = clientKey(request.headers, process.env.TRUST_PROXY, process.env.RATE_LIMIT_SALT ?? "");
    if (!(await takeTurn(db, key))) {
      return refuse(429, "Too many short links in one hour.", { "Retry-After": String(secondsLeft(Date.now())) });
    }
    return Response.json({ id: await saveBouquet(db, encode(result.bouquet)) }, { status: 201 });
  } catch (error) {
    // Only the message. The details of a database error can contain the stored row.
    console.error("A short link could not be stored:", error instanceof Error ? error.message : "unknown error");
    return refuse(503, "The short link could not be stored.");
  }
}
