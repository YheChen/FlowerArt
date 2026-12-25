/**
 * Measures how long a frame takes while the largest possible bouquet turns. It needs the finished app:
 *
 *   npm run build && npm start
 *   npm run measure
 *   npm run measure -- http://localhost:3100
 */
import { chromium, type Page } from "@playwright/test";
import { encode } from "@/lib/bouquet/codec";
import { COLOR, FLOWER, PAPER, RIBBON } from "@/lib/bouquet/ids";
import { LIMITS, type Bouquet, type Stem } from "@/lib/bouquet/types";
import { LONG_MESSAGE } from "../tests/long-message";

const SITE = process.argv[2] ?? "http://localhost:3000";
const SECONDS = 5;

const stems: Stem[] = [];
for (let i = 0; i < LIMITS.maxStems; i++) stems.push({ f: i % 2 === 0 ? FLOWER.hydrangea : FLOWER.peony, c: COLOR.blush });
const bouquet: Bouquet = {
  v: 1,
  seed: 1,
  stems,
  greens: ["eucalyptus", "fern", "babysbreath"],
  paper: PAPER.kraft,
  ribbon: RIBBON.crimson,
  to: "Mei",
  from: "Leo",
  message: LONG_MESSAGE,
};

/** Milliseconds between frames while the bouquet turns under a finger that keeps moving. */
async function turn(page: Page, width: number, height: number): Promise<number[]> {
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  let done = false;
  const measured = page
    .evaluate(async (seconds) => {
      const gaps: number[] = [];
      let last = await new Promise(requestAnimationFrame);
      const end = last + seconds * 1000;
      while (last < end) {
        const now = await new Promise(requestAnimationFrame);
        gaps.push(now - last);
        last = now;
      }
      return gaps;
    }, SECONDS)
    .finally(() => {
      done = true;
    });
  for (let i = 0; !done; i++) await page.mouse.move(width / 2 + Math.sin(i / 40) * width * 0.4, height / 2);
  await page.mouse.up();
  return measured;
}

function summary(gaps: number[]): string {
  const sorted = [...gaps].sort((a, b) => a - b);
  let total = 0;
  for (const gap of gaps) total += gap;
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))].toFixed(1);
  return `average ${(total / gaps.length).toFixed(1)} ms, 95 percent below ${at(0.95)} ms, slowest ${at(1)} ms`;
}

// Without this, Chromium draws WebGL on the CPU when it has no window.
const browser = await chromium.launch({ args: [process.platform === "darwin" ? "--use-angle=metal" : "--enable-gpu"] });
for (const [width, height, deviceScaleFactor] of [[1440, 900, 2], [390, 844, 3]] as const) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.goto(`${SITE}/b#${encode(bouquet)}`);
  await page.getByRole("button", { name: "Tap to unwrap" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.waitForTimeout(1000);
  const gpu = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "no WebGL2";
  });
  console.log(`${width}x${height} at ${deviceScaleFactor}x: ${summary(await turn(page, width, height))}`);
  console.log(`  drawn by ${gpu}`);
  await page.close();
}
await browser.close();
