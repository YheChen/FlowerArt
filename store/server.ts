import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Database } from "./database.ts";

/**
 * Keeps the short links in a SQLite file. The app asks for them over HTTP, because it can run on another
 * computer than the file. Every request has to bring the secret.
 *
 *   GET  /health         200
 *   POST /bouquets       201 { id } for { key, payload }, or 429 when this visitor made too many
 *   GET  /bouquets/<id>  200 { payload }, or 404
 */

/** Room for the longest payload and the JSON around it. */
const MAX_BODY = 4096 + 256;

type Answer = { status: number; body: object };

const secret = process.env.STORE_SECRET ?? "";
if (secret.length < 32) {
  console.error("STORE_SECRET needs at least 32 random characters, for example from: openssl rand -hex 32");
  process.exit(1);
}

// The letters are private, so only the owner may read the files.
process.umask(0o077);
const database = new Database(process.env.STORE_FOLDER ?? fileURLToPath(new URL("data", import.meta.url)));

function digest(text: string): Buffer {
  return createHash("sha256").update(text).digest();
}

const expected = digest(`Bearer ${secret}`);

/** Takes the same time for every wrong secret, so nobody can guess it piece by piece. */
function isAllowed(request: IncomingMessage): boolean {
  return timingSafeEqual(digest(request.headers.authorization ?? ""), expected);
}

function refuse(status: number, error: string): Answer {
  return { status, body: { error } };
}

/** Reads the body, but stops as soon as it is longer than any bouquet. */
async function readBody(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}

function parseJson(text: string): { key?: unknown; payload?: unknown } {
  try {
    return Object(JSON.parse(text));
  } catch {
    return {};
  }
}

async function save(request: IncomingMessage): Promise<Answer> {
  const text = await readBody(request);
  if (text === null) return refuse(413, "This is too long for a bouquet.");
  const { key, payload } = parseJson(text);
  if (typeof key !== "string" || key === "" || typeof payload !== "string" || payload === "" || payload.length > 4096) {
    return refuse(400, "Send { key, payload }.");
  }
  if (!database.takeTurn(key, Date.now())) return refuse(429, "Too many short links in one hour.");
  return { status: 201, body: { id: database.save(payload) } };
}

async function answer(request: IncomingMessage): Promise<Answer> {
  if (!isAllowed(request)) return refuse(401, "The secret is missing or wrong.");
  const route = `${request.method} ${request.url}`;
  if (route === "GET /health") return { status: 200, body: { ok: true } };
  if (route === "POST /bouquets") return save(request);
  if (route.startsWith("GET /bouquets/")) {
    const payload = database.load(route.slice("GET /bouquets/".length));
    return payload === null ? refuse(404, "There is no such bouquet.") : { status: 200, body: { payload } };
  }
  return refuse(404, "There is nothing here.");
}

/** Only the message. The rest of an error can contain the letter. */
function log(what: string, error: unknown): void {
  console.error(what, error instanceof Error ? error.message : "unknown error");
}

const server = createServer({ headersTimeout: 10_000, requestTimeout: 10_000 }, async (request, response) => {
  let result: Answer;
  try {
    result = await answer(request);
  } catch (error) {
    log("A request failed:", error);
    result = refuse(500, "This did not work.");
  }
  // Somebody who was refused may still be sending. Closing the connection ends that.
  if (result.status >= 400) response.setHeader("Connection", "close");
  response.writeHead(result.status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(result.body));
});

function backUp(): void {
  try {
    database.backUp(Date.now());
  } catch (error) {
    log("The daily copy could not be made:", error);
  }
}

backUp();
setInterval(backUp, 3_600_000);

server.listen(Number(process.env.PORT ?? 8787), process.env.HOST ?? "127.0.0.1", () => {
  const { address, port } = server.address() as AddressInfo;
  console.log(`The store answers on http://${address}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => {
      database.close();
      process.exit(0);
    });
  });
}
