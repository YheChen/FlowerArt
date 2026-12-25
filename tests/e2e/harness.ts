import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../..", import.meta.url));
let bundle: Promise<string> | null = null;

/** Loads the engine into the home page, which already serves the fonts. */
export async function openHarness(page: Page): Promise<void> {
  bundle ??= build({
    entryPoints: [`${root}/tests/harness/engine.ts`],
    bundle: true,
    write: false,
    format: "iife",
    target: "es2022",
    tsconfig: `${root}/tsconfig.json`,
    absWorkingDir: root,
  }).then((result) => result.outputFiles[0].text);
  await page.goto("/");
  await page.addScriptTag({ content: await bundle });
}
