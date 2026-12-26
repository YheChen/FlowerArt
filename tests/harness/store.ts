import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

export const SECRET = "only for tests ".repeat(3).trim();

/** Starts the store as a program of its own, the way it runs at home. */
export async function startStore(folder = mkdtempSync(join(tmpdir(), "store-")), port = 0) {
  const program = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "store/server.ts"], {
    cwd: root,
    env: { ...process.env, STORE_SECRET: SECRET, STORE_FOLDER: folder, HOST: "127.0.0.1", PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const ended = once(program, "exit");
  const failed = ended.then(() => Promise.reject(new Error("The store did not start")));
  const [line] = await Promise.race([once(program.stdout, "data"), failed]);
  failed.catch(() => {});
  return {
    url: String(line).match(/http:\S+/)![0],
    folder,
    stop: async () => {
      program.kill();
      await ended;
    },
  };
}
