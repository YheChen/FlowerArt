import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Database, LIMIT } from "@/store/database";
import { createId, isId } from "@/store/ids";
import { SECRET, startStore } from "../harness/store";

const today = new Date().toISOString().slice(0, 10);

describe("the store", () => {
  let store: Awaited<ReturnType<typeof startStore>>;

  beforeAll(async () => {
    store = await startStore();
  });

  afterAll(async () => {
    await store.stop();
    rmSync(store.folder, { recursive: true });
  });

  function ask(path: string, options: { body?: string; authorization?: string } = {}): Promise<Response> {
    const { body, authorization = `Bearer ${SECRET}` } = options;
    return fetch(store.url + path, { method: body === undefined ? "GET" : "POST", body, headers: { authorization } });
  }

  const letter = JSON.stringify({ key: "visitor", payload: "a letter" });

  it("tells nothing to somebody without the secret", async () => {
    const { id } = (await (await ask("/bouquets", { body: letter })).json()) as { id: string };
    for (const authorization of ["", "Bearer", "Bearer ", SECRET, `Bearer ${SECRET}x`, `bearer ${SECRET}`]) {
      for (const path of ["/health", `/bouquets/${id}`, "/", "/nothing"]) {
        const answer = await ask(path, { authorization });
        expect(answer.status, `${path} with "${authorization}"`).toBe(401);
        expect(await answer.json()).toEqual({ error: "The secret is missing or wrong." });
      }
      expect((await ask("/bouquets", { authorization, body: letter })).status).toBe(401);
      // Somebody who sends a lot is cut off, with or without an answer.
      const flood = await ask("/bouquets", { authorization, body: "x".repeat(3_000_000) }).catch(() => null);
      expect(flood?.status ?? 401).toBe(401);
    }
    expect((await ask("/health")).status).toBe(200);
  });

  it("gives back what it got", async () => {
    const answer = await ask("/bouquets", { body: letter });
    expect(answer.status).toBe(201);
    const { id } = (await answer.json()) as { id: string };
    expect(isId(id)).toBe(true);
    const stored = await ask(`/bouquets/${id}`);
    expect(stored.headers.get("cache-control")).toBe("no-store");
    expect(await stored.json()).toEqual({ payload: "a letter" });
    for (const other of [createId(), "", "' or 1=1 --", "%", `${id}?x`, "../health"]) {
      expect((await ask(`/bouquets/${encodeURIComponent(other)}`)).status, other).toBe(404);
    }
  });

  it("refuses what no app would send", async () => {
    const cases: [string, number][] = [
      ["", 400],
      ["not json", 400],
      ["null", 400],
      ["[]", 400],
      [JSON.stringify({ key: "visitor" }), 400],
      [JSON.stringify({ key: "", payload: "a letter" }), 400],
      [JSON.stringify({ key: "visitor", payload: 7 }), 400],
      [JSON.stringify({ key: "visitor", payload: "x".repeat(4097) }), 400],
      [JSON.stringify({ key: "visitor", payload: "x".repeat(5000) }), 413],
    ];
    for (const [body, status] of cases) expect((await ask("/bouquets", { body })).status, body.slice(0, 40)).toBe(status);
    expect((await ask("/bouquets", { body: JSON.stringify({ key: "visitor", payload: "x".repeat(4096) }) })).status).toBe(201);
    expect((await ask("/health")).status).toBe(200);
  });

  it("keeps the files private and makes a copy on the first day", () => {
    const file = join(store.folder, "bouquets.db");
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readdirSync(join(store.folder, "backups"))).toEqual([`bouquets-${today}.db`]);
    // Anybody with an account on the computer can look into the file while the store is running.
    const reader = new DatabaseSync(file, { readOnly: true });
    expect(reader.prepare("select payload, created_at from bouquets limit 1").get()).toEqual({
      payload: "a letter",
      created_at: expect.stringMatching(new RegExp(`^${today} \\d\\d:\\d\\d:\\d\\d$`)),
    });
    reader.close();
  });

  it("still knows everything after a restart", async () => {
    const { id } = (await (await ask("/bouquets", { body: letter })).json()) as { id: string };
    await store.stop();
    // It closed the file properly, so nothing is left next to it.
    expect(readdirSync(store.folder).sort()).toEqual(["backups", "bouquets.db"]);
    store = await startStore(store.folder);
    expect(await (await ask(`/bouquets/${id}`)).json()).toEqual({ payload: "a letter" });
  });

  it("does not start without a good secret", () => {
    for (const secret of ["", "short"]) {
      const env = { ...process.env, STORE_SECRET: secret, STORE_FOLDER: store.folder };
      const { status, stderr } = spawnSync(process.execPath, ["store/server.ts"], { env, encoding: "utf8" });
      expect(status).toBe(1);
      expect(stderr).toContain("STORE_SECRET needs at least 32 random characters");
    }
  });
});

describe("the file", () => {
  const HOUR = 3_600_000;
  const start = Date.UTC(2026, 11, 1, 10, 30);
  let folder: string;
  let database: Database;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "store-"));
    database = new Database(folder);
  });

  afterAll(() => {
    database.close();
    rmSync(folder, { recursive: true });
  });

  it("gives every visitor the same budget and a new one every hour", () => {
    const turns = Array.from({ length: LIMIT + 2 }, () => database.takeTurn("a", start));
    expect(turns).toEqual([...Array<boolean>(LIMIT).fill(true), false, false]);
    expect(database.takeTurn("b", start)).toBe(true);
    expect(database.takeTurn("a", start + HOUR / 2 - 1)).toBe(false);
    expect(database.takeTurn("a", start + HOUR / 2)).toBe(true);
    // The last hour is of no use any more.
    const reader = new DatabaseSync(join(folder, "bouquets.db"), { readOnly: true });
    expect(reader.prepare("select key, count from rate_limits").all()).toEqual([{ key: "a", count: 1 }]);
    reader.close();
  });

  it("keeps the copies of the last 14 days", () => {
    const backups = join(folder, "backups");
    const id = database.save("a letter");
    for (let day = 0; day < 20; day++) {
      // Half a copy, as after a power cut, is no obstacle.
      if (day > 0) writeFileSync(join(backups, "unfinished.db"), "half");
      for (let hour = 0; hour < 3; hour++) database.backUp(start + (day * 24 + hour) * HOUR);
    }
    const days = Array.from({ length: 14 }, (_, i) => `bouquets-2026-12-${String(i + 7).padStart(2, "0")}.db`);
    expect(readdirSync(backups).sort()).toEqual(days);
    const copy = new DatabaseSync(join(backups, days[0]), { readOnly: true });
    expect(copy.prepare("select id, payload from bouquets").all()).toEqual([{ id, payload: "a letter" }]);
    copy.close();
  });

  it("makes ids that do not repeat", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) seen.add(createId());
    expect(seen.size).toBe(5000);
    for (const id of seen) expect(isId(id)).toBe(true);
  });
});
