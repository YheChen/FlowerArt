import { expect, test, type Page } from "@playwright/test";
import type { Harness } from "../harness/engine";
import { openHarness } from "./harness";

type Win = { harness: Harness };

const stems = [
  { f: 2, c: 2 },
  { f: 1, c: 1 },
  { f: 4, c: 3 },
  { f: 3, c: 4 },
  { f: 5, c: 6 },
  { f: 6, c: 7 },
] as Parameters<Harness["compare"]>[0];

/** Small, because tests draw without a GPU. */
const size = { width: 480, height: 420 };

async function wrap(page: Page): Promise<void> {
  await page.setViewportSize(size);
  await openHarness(page);
  await page.evaluate((list) => (window as unknown as Win).harness.mount(list, {}, "Hello", true), stems);
}

const phases = (page: Page) => page.evaluate(() => (window as unknown as Win).harness.phases);
const yawOf = (page: Page) => page.evaluate(() => (window as unknown as Win).harness.stage.camera.yaw);

test("the parcel waits for a tap, opens by itself and ends with the open bouquet", async ({ page }) => {
  await wrap(page);
  await page.waitForTimeout(1200);
  expect(await phases(page)).toEqual(["closed"]);
  await page.mouse.click(240, 200);
  await expect.poll(() => phases(page)).toEqual(["closed", "opening"]);
  await expect.poll(() => phases(page), { timeout: 20_000 }).toEqual(["closed", "opening", "open"]);
});

test("dragging turns the closed parcel without opening it", async ({ page }) => {
  await wrap(page);
  await page.mouse.move(180, 200);
  await page.mouse.down();
  await page.mouse.move(300, 200, { steps: 6 });
  await page.mouse.up();
  expect(await yawOf(page)).toBeGreaterThan(0.3);
  expect(await phases(page)).toEqual(["closed"]);
});

test("skip shows the bouquet at once and replay plays it again", async ({ page }) => {
  await wrap(page);
  await page.mouse.click(240, 200);
  await expect.poll(() => phases(page)).toEqual(["closed", "opening"]);
  await page.evaluate(() => (window as unknown as Win).harness.stage.skip());
  expect(await phases(page)).toEqual(["closed", "opening", "open"]);
  // The copy of the last picture fades out and is removed.
  await expect(page.locator("canvas")).toHaveCount(1);
  await page.evaluate(() => (window as unknown as Win).harness.stage.replay());
  expect((await phases(page)).at(-1)).toBe("closed");
  await expect.poll(async () => (await phases(page)).at(-1)).toBe("opening");
  await expect.poll(async () => (await phases(page)).at(-1), { timeout: 20_000 }).toBe("open");
});

test("taking hold during the unwrap keeps the angle", async ({ page }) => {
  await wrap(page);
  await page.mouse.click(240, 200);
  await page.waitForTimeout(500);
  await page.mouse.move(240, 200);
  await page.mouse.down();
  await page.mouse.move(330, 200, { steps: 4 });
  const held = await yawOf(page);
  await page.waitForTimeout(600);
  expect(await yawOf(page)).toBe(held);
  await page.mouse.up();
  await expect.poll(async () => (await phases(page)).at(-1), { timeout: 20_000 }).toBe("open");
});

test("with reduced motion the parcel fades to the open bouquet and nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await wrap(page);
  const still = async () => {
    const before = await page.locator("canvas").screenshot();
    await page.waitForTimeout(700);
    return before.equals(await page.locator("canvas").screenshot());
  };
  expect(await still()).toBe(true);
  await page.mouse.click(240, 200);
  await expect.poll(() => phases(page)).toEqual(["closed", "open"]);
  await expect(page.locator("canvas")).toHaveCount(1);
  expect(await still()).toBe(true);
});

test("the parcel survives a lost GPU context", async ({ page }) => {
  await wrap(page);
  await page.evaluate(() => (window as unknown as Win).harness.stage.unwrap());
  await page.evaluate(async () => {
    const { stage } = (window as unknown as Win).harness;
    const gl = stage.canvas.getContext("webgl2")!;
    const extension = gl.getExtension("WEBGL_lose_context")!;
    extension.loseContext();
    await new Promise((resolve) => setTimeout(resolve, 200));
    extension.restoreContext();
  });
  await expect.poll(async () => (await phases(page)).at(-1), { timeout: 20_000 }).toBe("open");
});
