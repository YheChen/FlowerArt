import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/bouquets/route";
import { decode, encode } from "@/lib/bouquet/codec";
import { loadBouquet } from "@/lib/server/bouquets";
import { getDb } from "@/lib/server/db";
import { createId, isId } from "@/lib/server/ids";
import { LIMIT, clientKey, secondsLeft } from "@/lib/server/rateLimit";
import { migrate, startDatabase } from "../harness/database";
import { randomBouquet, testRng } from "./random-bouquet";

let database: Awaited<ReturnType<typeof startDatabase>>;

beforeAll(async () => {
  database = await startDatabase();
});

afterAll(async () => {
  await getDb()?.end();
  vi.unstubAllEnvs();
  await database.stop();
});

beforeEach(async () => {
  vi.stubEnv("DATABASE_URL", database.url);
  vi.stubEnv("RATE_LIMIT_SALT", "pepper");
  vi.stubEnv("TRUST_PROXY", "vercel");
  await getDb()!`truncate bouquets, rate_limits`;
});

function post(body: string, headers: Record<string, string> = {}): Promise<Response> {
  return POST(
    new Request("http://localhost/api/bouquets", {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.7", ...headers },
    }),
  );
}

const sample = (n: number) => randomBouquet(testRng(n));
const good = (n: number) => JSON.stringify({ payload: encode(sample(n)) });

describe("POST /api/bouquets", () => {
  it("stores a bouquet and hands out its id", async () => {
    const bouquet = sample(1);
    const response = await post(JSON.stringify({ payload: encode(bouquet) }));
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    expect(isId(id)).toBe(true);
    const stored = await loadBouquet(getDb()!, id);
    expect(decode(stored!)).toEqual({ ok: true, bouquet });
    expect(await loadBouquet(getDb()!, createId())).toBeNull();
    expect(await loadBouquet(getDb()!, "' or 1=1 --")).toBeNull();
  });

  it("answers 503 without a database or without a salt", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("RATE_LIMIT_SALT", "");
    expect((await post(good(1))).status).toBe(503);
    expect(log).toHaveBeenCalledOnce();
    vi.stubEnv("DATABASE_URL", "");
    expect((await post(good(1))).status).toBe(503);
    log.mockRestore();
  });

  it("answers 503 when the database is gone, and logs nothing of the letter", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DATABASE_URL", "postgres://nobody@127.0.0.1:1/nothing");
    expect((await post(good(1))).status).toBe(503);
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain(JSON.parse(good(1)).payload);
    await getDb()?.end();
    log.mockRestore();
  });

  it("refuses everything that is no bouquet, and does not count it", async () => {
    const payload = encode(sample(2));
    const middle = payload.length >> 1;
    const damaged = payload.slice(0, middle) + (payload[middle] === "A" ? "B" : "A") + payload.slice(middle + 1);
    const cases: [string, number, Record<string, string>?][] = [
      ["", 400],
      ["not json", 400],
      ["null", 400],
      ["{}", 400],
      [JSON.stringify({ payload: 7 }), 400],
      [JSON.stringify({ payload: "" }), 400],
      [JSON.stringify({ payload: damaged }), 400],
      [JSON.stringify({ payload: "A".repeat(5000) }), 413],
      ["x".repeat(3_000_000), 413],
      [good(2), 415, { "Content-Type": "text/plain" }],
    ];
    for (const [body, status, headers] of cases) {
      expect((await post(body, headers)).status, body.slice(0, 40)).toBe(status);
    }
    expect(await getDb()!`select 1 from rate_limits`).toHaveLength(0);
    expect(await getDb()!`select 1 from bouquets`).toHaveLength(0);
  });

  it(`allows ${LIMIT} links an hour for each address, also when they come at once`, async () => {
    const answers = await Promise.all(Array.from({ length: LIMIT + 5 }, (_, i) => post(good(i))));
    const refused = answers.filter((answer) => answer.status === 429);
    expect(refused).toHaveLength(5);
    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(LIMIT);
    const wait = Number(refused[0].headers.get("Retry-After"));
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(3600);
    expect((await post(good(99), { "x-forwarded-for": "203.0.113.8" })).status).toBe(201);
    expect((await post(good(99))).status).toBe(429);
    expect(await getDb()!`select 1 from bouquets`).toHaveLength(LIMIT + 1);
  });

  it("never stores the address, and forgets old hours", async () => {
    const sql = getDb()!;
    await sql`insert into rate_limits values ('old', now() - interval '2 hours', 3)`;
    await post(good(1));
    const rows = await sql`select * from rate_limits`;
    expect(rows).toHaveLength(1);
    expect(rows[0].key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows)).not.toContain("203.0.113.7");
  });
});

describe("clientKey", () => {
  const key = (headers: Record<string, string>, proxy?: string, salt = "pepper") => clientKey(new Headers(headers), proxy, salt);

  it("reads only the header of the chosen proxy", () => {
    const both = { "x-forwarded-for": "198.51.100.1, 10.0.0.1", "cf-connecting-ip": "198.51.100.2" };
    expect(key(both, "vercel")).toBe(key({ "x-forwarded-for": "198.51.100.1" }, "vercel"));
    expect(key(both, "cloudflare")).toBe(key({ "cf-connecting-ip": "198.51.100.2" }, "cloudflare"));
    expect(key(both, "vercel")).not.toBe(key(both, "cloudflare"));
    // Without a proxy, a visitor could invent every header, so nobody is told apart.
    for (const proxy of ["none", undefined, "typo"]) expect(key(both, proxy)).toBe(key({}, proxy));
    expect(key({ "x-forwarded-for": "nonsense" }, "vercel")).toBe(key({}, "vercel"));
  });

  it("treats a home network with IPv6 as one address", () => {
    const at = (ip: string) => key({ "cf-connecting-ip": ip }, "cloudflare");
    expect(at("2001:db8:1:2:aaaa::1")).toBe(at("2001:0db8:0001:0002:bbbb:cccc:dddd:eeee"));
    expect(at("2001:db8:1:2::1")).not.toBe(at("2001:db8:1:3::1"));
    expect(at("2001:db8::1")).toBe(at("2001:db8:0:0:5::"));
    expect(at("::1")).toBe(at("::2"));
    expect(at("::1")).not.toBe(at("2001:db8::1"));
  });

  it("depends on the salt", () => {
    const headers = { "x-forwarded-for": "198.51.100.1" };
    expect(key(headers, "vercel", "a")).not.toBe(key(headers, "vercel", "b"));
  });
});

describe("the rest", () => {
  it("runs the migration again without harm", async () => {
    await post(good(1));
    expect(await migrate(database.url)).toBe("The tables for short links are ready.");
    expect(await getDb()!`select 1 from bouquets`).toHaveLength(1);
  });

  it("makes ids that do not repeat", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) seen.add(createId());
    expect(seen.size).toBe(5000);
    for (const id of seen) expect(isId(id)).toBe(true);
  });

  it("counts down to the next full hour", () => {
    expect(secondsLeft(Date.UTC(2026, 0, 1, 10, 0, 0))).toBe(3600);
    expect(secondsLeft(Date.UTC(2026, 0, 1, 10, 59, 59))).toBe(1);
  });
});
