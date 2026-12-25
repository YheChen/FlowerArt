import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const root = fileURLToPath(new URL("../..", import.meta.url));

/** Runs the real migration script and returns what it printed. */
export async function migrate(url: string): Promise<string> {
  const env = { ...process.env, DATABASE_URL: url };
  const { stdout } = await promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], { cwd: root, env });
  return stdout.trim();
}

/** A Postgres that lives in memory and answers on a free local port, with the tables in place. */
export async function startDatabase(): Promise<{ url: string; stop: () => Promise<void> }> {
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 10 });
  await server.start();
  // One connection for each client, because all of them share a single session in here.
  const url = `postgres://postgres:postgres@${server.getServerConn()}/postgres?max=1`;
  await migrate(url);
  return {
    url,
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
}
