import { describe, expect, test } from "vitest";
import { RESOLUTIONS } from "@/lib/bouquet/catalog";
import { Camera, KEY_STEP, PITCH_MAX, PITCH_MIN, angleDelta } from "@/lib/engine/camera";
import { FrameGovernor, MIN_COLS, chooseGrid } from "@/lib/engine/grid";

function settle(camera: Camera, seconds = 6): number {
  let t = 0;
  while (t < seconds && camera.step(1 / 60)) t += 1 / 60;
  return t;
}

describe("camera", () => {
  test("dragging has no limit on yaw and clamps pitch", () => {
    const camera = new Camera();
    camera.grab();
    for (let i = 0; i < 100; i++) camera.drag(0.5, 0.5);
    expect(camera.yaw).toBeCloseTo(50);
    expect(camera.pitch).toBeCloseTo(PITCH_MAX);
    camera.drag(0, -9);
    expect(camera.pitch).toBeCloseTo(PITCH_MIN);
  });

  test("a flick glides and stops", () => {
    const camera = new Camera();
    camera.grab();
    camera.release(3, 0);
    const seconds = settle(camera);
    expect(camera.yaw).toBeGreaterThan(1);
    expect(seconds).toBeLessThan(4);
    expect(camera.step(1 / 60)).toBe(false);
  });

  test("arrow keys turn by exactly 15 degrees each and add up", () => {
    const camera = new Camera();
    camera.nudge(KEY_STEP);
    camera.nudge(KEY_STEP);
    settle(camera);
    expect(camera.yaw).toBeCloseTo(2 * KEY_STEP, 5);
  });

  test("turning to an angle takes the short way and does not overshoot", () => {
    const camera = new Camera();
    camera.yaw = 0.2;
    camera.turnTo(Math.PI * 2 - 0.2);
    let least = camera.yaw;
    for (let i = 0; i < 300; i++) {
      camera.step(1 / 60);
      least = Math.min(least, camera.yaw);
    }
    expect(camera.yaw).toBeCloseTo(-0.2, 3);
    expect(least).toBeGreaterThan(-0.21);
    expect(angleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
  });
});

describe("grid", () => {
  test("phones get 72 to 90 columns", () => {
    for (const [w, h, dpr] of [[390, 844, 3], [360, 740, 3], [360, 740, 2], [320, 568, 2], [430, 932, 3], [412, 915, 2.625]]) {
      const grid = chooseGrid(w, h, dpr);
      expect(grid.cols).toBeGreaterThanOrEqual(72);
      expect(grid.cols).toBeLessThanOrEqual(90);
    }
  });

  test("the grid always fits the canvas and uses whole pixels", () => {
    for (let w = 200; w < 2600; w += 137) {
      for (const dpr of [1, 1.5, 2, 3]) {
        const h = 300 + ((w * 7) % 1100);
        const grid = chooseGrid(w, h, dpr);
        expect(Number.isInteger(grid.cellW)).toBe(true);
        expect(grid.cols * grid.cellW).toBeLessThanOrEqual(Math.round(w * dpr));
        expect(grid.rows * grid.cellW * 2).toBeLessThanOrEqual(Math.round(h * dpr));
      }
    }
  });

  test("desktop rows stay near 100 and glyphs stay readable", () => {
    expect(chooseGrid(1440, 900, 1)).toEqual({ cols: 240, rows: 75, cellW: 6 });
    expect(chooseGrid(1440, 900, 2)).toEqual({ cols: 288, rows: 90, cellW: 10 });
    expect(chooseGrid(2560, 1440, 1).rows).toBeGreaterThan(95);
  });

  test("every step toward finer characters shows on every screen", () => {
    const phones = [[320, 568, 2], [360, 740, 2], [360, 740, 3], [390, 844, 3], [412, 915, 2.625], [430, 932, 3], [844, 390, 3]];
    const others = [[768, 1024, 2], [1024, 768, 1], [1366, 768, 1], [1440, 900, 1], [1440, 900, 2], [1920, 1080, 1], [2560, 1440, 1], [1536, 864, 1.25]];
    for (const [w, h, dpr] of [...phones, ...others]) {
      let before = 0;
      for (const { name, steps } of RESOLUTIONS) {
        const { cols, cellW } = chooseGrid(w, h, dpr, steps);
        expect(cols, `${name} at ${w}x${h}, ${dpr}x`).toBeGreaterThan(before);
        expect(Number.isInteger(cellW)).toBe(true);
        before = cols;
      }
    }
    // In a low window with large pixels some steps look the same, but none of them goes backwards.
    const low = RESOLUTIONS.map(({ steps }) => chooseGrid(640, 420, 1, steps).cellW);
    expect(low).toEqual([8, 6, 4, 4, 3, 3]);
  });

  test("without steps nothing changes, and coarse characters stay coarse on a slow device", () => {
    expect(chooseGrid(1440, 900, 2, 0)).toEqual(chooseGrid(1440, 900, 2));
    const coarse = chooseGrid(390, 844, 3, -2);
    expect(coarse.cols).toBeLessThan(MIN_COLS);
    expect(chooseGrid(390, 844, 3, -2, 0.4)).toEqual(coarse);
  });
});

describe("frame governor", () => {
  const run = (governor: FrameGovernor, ms: () => number, frames: number) => {
    for (let i = 0; i < frames; i++) governor.sample(ms());
  };

  test("leaves fast devices alone", () => {
    const governor = new FrameGovernor();
    run(governor, () => 16, 600);
    expect(governor.quality).toBe(1);
  });

  test("steps down until frames are fast enough, and never below 64 columns", () => {
    const governor = new FrameGovernor();
    run(governor, () => 60 * governor.quality ** 2, 600);
    expect(governor.quality).toBeLessThan(0.7);
    expect(chooseGrid(390, 844, 3, 0, governor.quality).cols).toBeGreaterThanOrEqual(MIN_COLS);
    expect(chooseGrid(390, 844, 3, 0, 0.2).cols).toBeGreaterThanOrEqual(MIN_COLS);
  });

  test("takes the step back when it does not help", () => {
    const governor = new FrameGovernor();
    run(governor, () => 33, 600);
    expect(governor.quality).toBe(1);
  });
});
