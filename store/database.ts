import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createId } from "./ids.ts";

/** Short links one visitor can make in one hour of the clock. */
export const LIMIT = 20;

/** The file never grows beyond 256 MB, so nobody can fill the disk with bouquets. */
const MAX_PAGES = 65_536;

/** Days with a copy of the file. */
const COPIES = 14;

const HOUR = 3_600_000;

/** The SQLite file with all short links. */
export class Database {
  private readonly db: DatabaseSync;
  private readonly folder: string;

  /** Opens bouquets.db in this folder, or creates it. */
  constructor(folder: string) {
    this.folder = folder;
    mkdirSync(folder, { recursive: true });
    // Somebody may look into the file with sqlite3 at the same time. The two then wait for each other.
    this.db = new DatabaseSync(join(folder, "bouquets.db"), { timeout: 5000 });
    this.db.exec(`
      pragma journal_mode = wal;
      pragma max_page_count = ${MAX_PAGES};
      create table if not exists bouquets (
        id text primary key,
        payload text not null check (length(payload) <= 4096),
        created_at text not null default current_timestamp
      ) strict;
      create table if not exists rate_limits (
        key text not null,
        hour integer not null,
        count integer not null,
        primary key (key, hour)
      ) strict;
    `);
  }

  /** Counts one more link for this visitor. Returns false when the hour is used up. */
  takeTurn(key: string, now: number): boolean {
    const hour = Math.floor(now / HOUR);
    this.db.prepare("delete from rate_limits where hour < ?").run(hour);
    const row = this.db
      .prepare(
        `insert into rate_limits (key, hour, count) values (?, ?, 1)
         on conflict (key, hour) do update set count = count + 1
         returning count`,
      )
      .get(key, hour);
    return Number(row?.count) <= LIMIT;
  }

  /** Stores an encoded bouquet and returns the name of its short link. */
  save(payload: string): string {
    const id = createId();
    this.db.prepare("insert into bouquets (id, payload) values (?, ?)").run(id, payload);
    return id;
  }

  /** The encoded bouquet behind a short link, or null when there is none. */
  load(id: string): string | null {
    const row = this.db.prepare("select payload from bouquets where id = ?").get(id);
    return row ? String(row.payload) : null;
  }

  /** Copies the file into backups/, once a day. */
  backUp(now: number): void {
    const folder = join(this.folder, "backups");
    const file = join(folder, `bouquets-${new Date(now).toISOString().slice(0, 10)}.db`);
    if (existsSync(file)) return;
    mkdirSync(folder, { recursive: true });
    // SQLite only writes into a new file. After a power cut, half a copy can be left over.
    const unfinished = join(folder, "unfinished.db");
    rmSync(unfinished, { force: true });
    this.db.prepare("vacuum into ?").run(unfinished);
    renameSync(unfinished, file);
    // Old copies only go once a new one is there.
    const copies = readdirSync(folder).filter((name) => name.startsWith("bouquets-"));
    for (const name of copies.sort().slice(0, -COPIES)) rmSync(join(folder, name));
  }

  close(): void {
    this.db.close();
  }
}
