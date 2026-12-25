import { expect, test } from "@playwright/test";
import type { Harness } from "../harness/engine";
import { openHarness } from "./harness";

const stems = [
  { f: 2, c: 2 },
  { f: 1, c: 1 },
  { f: 4, c: 3 },
  { f: 3, c: 4 },
  { f: 2, c: 7 },
  { f: 5, c: 6 },
  { f: 6, c: 7 },
] as Parameters<Harness["compare"]>[0];

for (const degrees of [0, 90, 180, 270]) {
  test(`WebGL and CPU draw the same picture at yaw ${degrees}`, async ({ page }) => {
    await openHarness(page);
    const result = await page.evaluate(
      ([list, yaw]) => {
        const { harness } = window as unknown as { harness: Harness };
        return harness.compare(list, { yaw, pitch: 0.22, roll: 0, scale: 72, centerY: -0.35 }, 120, 75, 6);
      },
      [stems, (degrees * Math.PI) / 180] as const,
    );
    await page.locator("#shot").screenshot({ path: `test-results/compare-${degrees}.png` });
    expect(result.filled).toBeGreaterThan(1500);
    // Edges may round to a different sample, everything else has to agree.
    expect(result.outline / result.filled).toBeLessThan(0.03);
    expect(result.colorError).toBeLessThan(6);
    expect(result.inkError).toBeLessThan(0.05);
  });
}
