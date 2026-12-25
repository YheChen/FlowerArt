import { expect, test, type Page } from "@playwright/test";
import type { Harness } from "../harness/engine";
import { LONG_MESSAGE } from "../long-message";
import { openHarness } from "./harness";

type Win = { harness: Harness };

const stems = [
  { f: 2, c: 2 },
  { f: 1, c: 1 },
  { f: 4, c: 3 },
  { f: 3, c: 4 },
  { f: 2, c: 7 },
  { f: 1, c: 2 },
  { f: 3, c: 9 },
  { f: 6, c: 7 },
  { f: 4, c: 7 },
  { f: 5, c: 6 },
] as Parameters<Harness["compare"]>[0];

const CHINESE = "生日快乐！愿你每天都有花开，\n每一步都走得稳稳当当。\n外婆说等你回来包饺子。🥟";

async function turnToBack(page: Page, message: string): Promise<void> {
  await openHarness(page);
  await page.evaluate(([list, text]) => (window as unknown as Win).harness.mount(list, {}, text), [stems, message] as const);
  await page.evaluate(() => {
    const { stage } = (window as unknown as Win).harness;
    stage.camera.jumpTo(Math.PI);
    stage.request();
  });
  await page.waitForTimeout(400);
}

for (const [name, width, height] of [
  ["laptop", 1440, 900],
  ["phone", 390, 844],
] as const) {
  test(`a letter of 280 characters is large enough to read on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await turnToBack(page, LONG_MESSAGE);
    await page.screenshot({ path: `test-results/letter-${name}.png` });
    const column = await page.evaluate(() => {
      const { stage } = (window as unknown as Win).harness;
      return (stage.textSize?.column ?? 0) / window.devicePixelRatio;
    });
    expect(column).toBeGreaterThanOrEqual(8);
    expect(await page.evaluate(() => (window as unknown as Win).harness.letterMatch())).toBeGreaterThan(0.999);
  });
}

test("a letter in Chinese shows its own characters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await turnToBack(page, CHINESE);
  await page.screenshot({ path: "test-results/letter-chinese.png" });
  expect(await page.evaluate(() => (window as unknown as Win).harness.letterMatch())).toBeGreaterThan(0.999);
});
