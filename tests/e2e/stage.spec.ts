import { expect, test, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import type { Harness } from "../harness/engine";
import { openHarness } from "./harness";

const stems = [
  { f: 2, c: 2 },
  { f: 1, c: 1 },
  { f: 4, c: 3 },
  { f: 3, c: 4 },
  { f: 5, c: 6 },
] as Parameters<Harness["compare"]>[0];

type Win = { harness: Harness };

async function mount(page: Page, options: { software?: boolean; spin?: number } = {}): Promise<void> {
  await openHarness(page);
  await page.evaluate(([list, extra]) => (window as unknown as Win).harness.mount(list, extra), [stems, options] as const);
}

const yawOf = (page: Page) => page.evaluate(() => (window as unknown as Win).harness.stage.camera.yaw);
const pitchOf = (page: Page) => page.evaluate(() => (window as unknown as Win).harness.stage.camera.pitch);

/** Share of pixels that are not background, read from a real screenshot. */
async function inked(page: Page): Promise<number> {
  const { width, height, data } = PNG.sync.read(await page.locator("canvas").screenshot());
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 90) count++;
  return count / (width * height);
}

test("the grid follows the window and always covers whole pixels", async ({ page }) => {
  await mount(page);
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1023, height: 701 },
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(() => page.evaluate(() => window.innerWidth - document.querySelector("canvas")!.getBoundingClientRect().width))
      .toBeLessThan(12);
    const box = await page.evaluate(() => {
      const canvas = document.querySelector("canvas")!;
      const rect = canvas.getBoundingClientRect();
      const { cols, rows, cellW } = (window as unknown as Win).harness.stage.size;
      return { css: [rect.width, rect.height], pixels: [canvas.width, canvas.height], cols, rows, cellW, x: rect.x, y: rect.y };
    });
    expect(box.css).toEqual(box.pixels);
    expect(box.pixels).toEqual([box.cols * box.cellW, box.rows * box.cellW * 2]);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(await inked(page)).toBeGreaterThan(0.04);
  }
});

test("dragging turns the bouquet with the pointer, all the way around", async ({ page }) => {
  await mount(page);
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const before = await yawOf(page);
    await page.mouse.move(400, 450);
    await page.mouse.down();
    await page.mouse.move(900, 450, { steps: 8 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    total += (await yawOf(page)) - before;
  }
  expect(total).toBeGreaterThan(Math.PI * 2);
  await page.mouse.move(700, 100);
  await page.mouse.down();
  await page.mouse.move(700, 890, { steps: 8 });
  expect(await pitchOf(page)).toBeLessThan(0.62);
  await page.mouse.up();
});

test("a flick keeps turning for a moment, then rests", async ({ page }) => {
  // Small, because tests draw without a GPU and a flick needs quick frames.
  await page.setViewportSize({ width: 420, height: 320 });
  await mount(page);
  await expect(async () => {
    await page.mouse.move(120, 160);
    await page.mouse.down();
    await page.mouse.move(260, 160, { steps: 3 });
    await page.mouse.up();
    const released = await yawOf(page);
    await expect.poll(() => yawOf(page), { timeout: 700 }).toBeGreaterThan(released + 0.05);
  }).toPass({ timeout: 15_000 });
  // Slow frames stretch the glide, so this waits for rest and not for a fixed time.
  await expect(async () => {
    const before = await yawOf(page);
    await page.waitForTimeout(300);
    expect(await yawOf(page)).toBe(before);
  }).toPass({ timeout: 15_000 });
});

test("arrow keys turn by 15 degrees", async ({ page }) => {
  await mount(page);
  await page.locator("canvas").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => yawOf(page)).toBeCloseTo(Math.PI / 4, 4);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => yawOf(page)).toBeCloseTo(Math.PI / 6, 4);
});

test("the picture comes back after the GPU context is lost", async ({ page }) => {
  await mount(page);
  const before = await inked(page);
  await page.evaluate(async () => {
    const { stage } = (window as unknown as Win).harness;
    const lose = stage.canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    const restored = new Promise((resolve) => stage.canvas.addEventListener("webglcontextrestored", resolve, { once: true }));
    lose.loseContext();
    await new Promise((resolve) => setTimeout(resolve, 100));
    lose.restoreContext();
    await restored;
  });
  await page.waitForTimeout(200);
  expect(await inked(page)).toBeCloseTo(before, 3);
});

test("mounting twice leaves one working canvas", async ({ page }) => {
  await mount(page);
  await page.evaluate((list) => (window as unknown as Win).harness.mount(list), stems);
  await expect(page.locator("canvas")).toHaveCount(1);
  expect(await inked(page)).toBeGreaterThan(0.04);
});

test("without WebGL2 the CPU draws a smaller picture", async ({ page }) => {
  await mount(page, { software: true });
  const { cols, rows } = await page.evaluate(() => (window as unknown as Win).harness.stage.size);
  expect(cols).toBeLessThanOrEqual(72);
  expect(rows).toBeLessThanOrEqual(60);
  expect(await inked(page)).toBeGreaterThan(0.02);
  await page.screenshot({ path: "test-results/software.png" });
});
