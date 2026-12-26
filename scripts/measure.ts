/**
 * Measures how long a frame takes while the largest possible bouquet turns, first at the normal
 * resolution and then at the highest one. It needs the finished app:
 *
 *   npm run build && npm start
 *   npm run measure
 *   npm run measure -- http://localhost:3100
 */
import { chromium, type Page } from "@playwright/test";
import { RESOLUTIONS, getResolution } from "@/lib/bouquet/catalog";
import { encode } from "@/lib/bouquet/codec";
import { COLOR, FLOWER, PAPER, RIBBON } from "@/lib/bouquet/ids";
import { LIMITS, type Bouquet, type Stem } from "@/lib/bouquet/types";
import { openHarness } from "../tests/e2e/harness";
import { LONG_MESSAGE } from "../tests/long-message";

const SITE = process.argv[2] ?? "http://localhost:3000";
const SECONDS = 3;

const stems: Stem[] = [];
for (let i = 0; i < LIMITS.maxStems; i++) stems.push({ f: i % 2 === 0 ? FLOWER.hydrangea : FLOWER.peony, c: COLOR.blush });
const bouquet: Bouquet = {
  v: 1,
  seed: 1,
  stems,
  greens: ["eucalyptus", "fern", "babysbreath"],
  paper: PAPER.kraft,
  ribbon: RIBBON.crimson,
  to: "Amy",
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

type Harness = {
  harness: {
    mount(stems: Stem[], options: object, message: string): Promise<void>;
    stage: { canvas: HTMLCanvasElement; camera: { yaw: number }; setResolution(steps: number): void; draw(): void };
  };
};

/**
 * Milliseconds for one frame when nobody waits for the screen, with the work of the graphics card.
 * Chips save power until they are busy for a second or so, so this gives the fastest and the
 * slowest of six rounds.
 */
async function drawing(page: Page, steps: number): Promise<string> {
  await openHarness(page);
  const rounds = await page.evaluate(
    async ({ flowers, message, finer }) => {
      const { harness } = window as unknown as Harness;
      await harness.mount(flowers, {}, message);
      const { stage } = harness;
      stage.setResolution(finer);
      await new Promise((resolve) => setTimeout(resolve, 800));
      const gl = stage.canvas.getContext("webgl2")!;
      const pixel = new Uint8Array(4);
      const means: number[] = [];
      // The first two rounds only warm up.
      for (let round = -2; round < 6; round++) {
        const start = performance.now();
        let frames = 0;
        for (; performance.now() - start < 250; frames++) {
          stage.camera.yaw += 0.02;
          stage.draw();
          // This waits until the graphics card is done.
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        }
        if (round >= 0) means.push((performance.now() - start) / frames);
      }
      return means;
    },
    { flowers: stems, message: LONG_MESSAGE, finer: steps },
  );
  return `${Math.min(...rounds).toFixed(1)} to ${Math.max(...rounds).toFixed(1)}`;
}

function summary(gaps: number[]): string {
  const sorted = [...gaps].sort((a, b) => a - b);
  let total = 0;
  for (const gap of gaps) total += gap;
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))].toFixed(1);
  return `average ${(total / gaps.length).toFixed(1)} ms, 95 percent below ${at(0.95)} ms, slowest ${at(1)} ms`;
}

// Without a window, Chromium only uses the graphics card when it is told to.
const HARDWARE = process.platform === "darwin" ? ["--use-angle=metal"] : ["--enable-gpu"];
/** Draws on the processor. If this is fast enough, a slow phone has a good chance too. */
const SOFTWARE = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

for (const [width, height, deviceScaleFactor, args] of [[1440, 900, 2, HARDWARE], [390, 844, 3, HARDWARE], [390, 844, 3, SOFTWARE]] as const) {
  const browser = await chromium.launch({ args: [...args] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, baseURL: SITE });
  await page.goto(`${SITE}/b#${encode(bouquet)}`);
  await page.getByRole("button", { name: "Tap to unwrap" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  // The slider for the resolution only shows up once somebody has seen the back.
  for (let i = 0; i < 12; i++) await page.getByRole("img").press("ArrowRight");
  const slider = page.getByRole("slider");
  await slider.waitFor();
  const gpu = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "no WebGL2";
  });
  console.log(`${width}x${height} at ${deviceScaleFactor}x, drawn by ${gpu}`);
  const columns = () => page.getByRole("img").getAttribute("data-columns");
  const lines: string[] = [];
  for (const { name, steps } of [getResolution(), RESOLUTIONS[RESOLUTIONS.length - 1]]) {
    if (steps > 0) await slider.press("End");
    const wanted = await columns();
    const gaps = await turn(page, width, height);
    const kept = await columns();
    lines.push(`  ${name}, ${wanted} columns${kept === wanted ? "" : `, later ${kept}`}: ${summary(gaps)}`);
  }
  for (const { steps } of [getResolution(), RESOLUTIONS[RESOLUTIONS.length - 1]]) {
    console.log(lines.shift());
    console.log(`    ${await drawing(page, steps)} ms of that are drawing`);
  }
  await browser.close();
}
