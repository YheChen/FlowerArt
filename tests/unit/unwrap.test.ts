import { describe, expect, test } from "vitest";
import { FLOWER, GREEN } from "@/lib/bouquet/ids";
import type { GreenName } from "@/lib/bouquet/types";
import { buildBouquet, type Arrangement } from "@/lib/engine/bouquet";
import { PETAL_STRIDE, driftPetals, petalBuffer } from "@/lib/engine/drift";
import { GLYPH_COUNT } from "@/lib/engine/glyphs";
import { chooseGrid } from "@/lib/engine/grid";
import { withLetter, viewScene, type Picture } from "@/lib/engine/scene";
import { KEYFRAMES, TIMELINE, Unwrap, fitBetween, openAt } from "@/lib/engine/unwrap";
import { SUB_X, SUB_Y, project } from "@/lib/engine/view";
import { SECTIONS, sectionOpen } from "@/lib/engine/wrapper";
import { LONG_MESSAGE } from "../long-message";
import { MIXED, arrange, many } from "./engine-fixtures";
import { randomBouquet, testRng } from "./random-bouquet";

const greens = Object.keys(GREEN) as GreenName[];

describe("timeline", () => {
  test("opens steadily from 0 to 1 and never goes back", () => {
    let before = 0;
    for (let t = 0; t <= 3.5; t += 0.01) {
      const open = openAt(t);
      expect(open).toBeGreaterThanOrEqual(before);
      before = open;
    }
    expect(openAt(0)).toBe(0);
    expect(openAt(3.4)).toBe(1);
  });

  test("the sections peel one after another, and neighbors do not follow each other", () => {
    const half: number[] = [];
    for (let g = 0; g < SECTIONS; g++) {
      let t = 0;
      while (sectionOpen(g, openAt(t)) < 0.5) t += 0.01;
      half.push(t);
    }
    const order = half.map((t, g) => ({ t, g })).sort((a, b) => a.t - b.t);
    for (let i = 1; i < SECTIONS; i++) {
      expect(order[i].t).toBeGreaterThan(order[i - 1].t);
      const step = Math.abs(order[i].g - order[i - 1].g);
      expect(Math.min(step, SECTIONS - step)).toBeGreaterThan(1);
    }
    // The table in the plan has the paper moving from 0.6 to 2.4 seconds.
    expect(order[0].t).toBeGreaterThan(0.6);
    expect(order[SECTIONS - 1].t).toBeLessThan(2.4);
  });

  const parcel = () => new Unwrap(arrange(MIXED), buildBouquet(arrange(MIXED)).positions);

  test("waits for the tap, plays for 5 seconds, then only swings a little", () => {
    const unwrap = parcel();
    for (let i = 0; i < 200; i++) expect(unwrap.step(0.1)).toBe(true);
    expect(unwrap.phase).toBe("closed");
    expect(unwrap.moment.open).toBe(0);
    unwrap.start();
    let widest = 0;
    for (let t = 0; t < 4.95; t += 0.05) {
      expect(unwrap.phase).toBe("opening");
      unwrap.step(0.05);
      widest = Math.max(widest, unwrap.moment.yaw);
    }
    expect(widest).toBeCloseTo(Math.PI / 2, 1);
    unwrap.step(0.1);
    expect(unwrap.phase).toBe("open");
    let steps = 0;
    while (unwrap.step(0.1)) {
      steps++;
      // The letter shows from about 110 degrees on.
      expect(Math.abs(unwrap.moment.yaw)).toBeLessThan(0.5);
    }
    expect(steps).toBeLessThan(600);
    expect(unwrap.moment.yaw).toBeCloseTo(0, 5);
  });

  test("nothing jumps from one frame to the next", () => {
    const unwrap = parcel();
    unwrap.step(1.3);
    unwrap.start();
    let before = unwrap.moment;
    for (let i = 0; i < 1200; i++) {
      unwrap.step(1 / 60);
      const now = unwrap.moment;
      expect(Math.abs(now.open - before.open)).toBeLessThan(0.01);
      expect(Math.abs(now.yaw - before.yaw)).toBeLessThan(0.06);
      expect(Math.abs(now.roll - before.roll)).toBeLessThan(0.05);
      expect(Math.abs(now.letter - before.letter)).toBeLessThan(0.06);
      before = now;
    }
  });

  test("taking hold of the bouquet moves the turn into the camera", () => {
    const unwrap = parcel();
    unwrap.start();
    unwrap.step(4.1);
    const { yaw } = unwrap.moment;
    expect(yaw).toBeGreaterThan(1);
    expect(unwrap.release()).toBe(yaw);
    expect(unwrap.moment.yaw).toBe(0);
    unwrap.step(0.01);
    expect(unwrap.phase).toBe("open");
    expect(unwrap.step(0.1)).toBe(false);
  });

  test("skip goes to the end and reset closes it again", () => {
    const unwrap = parcel();
    unwrap.start();
    unwrap.step(1);
    unwrap.skip();
    expect(unwrap.phase).toBe("open");
    expect(unwrap.moment).toMatchObject({ open: 1, letter: 1, petals: null });
    unwrap.reset();
    expect(unwrap.phase).toBe("closed");
    expect(unwrap.moment).toMatchObject({ open: 0, letter: 0, petals: null });
  });

  test("with reduced motion nothing sways, turns or falls", () => {
    const unwrap = new Unwrap(arrange(MIXED), buildBouquet(arrange(MIXED)).positions, true);
    expect(unwrap.step(1)).toBe(false);
    expect(unwrap.moment).toEqual({ open: 0, roll: 0, yaw: 0, letter: 0, petals: null });
    unwrap.start();
    expect(unwrap.phase).toBe("open");
    for (let i = 0; i < 100; i++) {
      expect(unwrap.step(0.1)).toBe(false);
      expect(unwrap.moment).toEqual({ open: 1, roll: 0, yaw: 0, letter: 1, petals: null });
    }
  });
});

test("keyframes are built one at a time and end at the open bouquet", () => {
  const open = buildBouquet(arrange(MIXED)).positions;
  const unwrap = new Unwrap(arrange(MIXED), open);
  const slots: number[] = [];
  for (let slot = unwrap.prepare(); slot >= 0; slot = unwrap.prepare()) slots.push(slot);
  expect(slots).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(unwrap.frames).toHaveLength(KEYFRAMES);
  expect(unwrap.frames[KEYFRAMES - 1]).toBe(open);
  for (const frame of unwrap.frames) expect(frame).toHaveLength(open.length);
});

test("the picture holds everything while the parcel opens", () => {
  const next = testRng(8);
  const cases: [string, Arrangement][] = [["one lily", arrange(many(FLOWER.lily, 1))], ["15 lilies", arrange(many(FLOWER.lily, 15), { greens })]];
  for (let i = 0; i < 4; i++) cases.push([`random ${i}`, randomBouquet(next)]);
  for (const [name, arrangement] of cases) {
    const scene = withLetter(buildBouquet(arrangement), { v: 1, to: "", from: "", message: LONG_MESSAGE, ...arrangement });
    const unwrap = new Unwrap(arrangement, scene.mesh.positions);
    while (unwrap.prepare() >= 0);
    for (const [width, height, dpr] of [[1440, 900, 1], [390, 844, 2]]) {
      const picture: Picture = { ...chooseGrid(width, height, dpr), dpr, top: 0, bottom: 0 };
      const w = picture.cols * SUB_X;
      const h = picture.rows * SUB_Y;
      unwrap.frames.forEach((positions, slot) => {
        const open = slot / (KEYFRAMES - 1);
        const view = viewScene(scene, picture, null, { yaw: 0.3, pitch: 0.22, fit: fitBetween(unwrap.fit, scene.fit, open) });
        let outside = 0;
        for (let i = 0; i < positions.length; i += 3) {
          const { x, y } = project(view, [positions[i], positions[i + 1], positions[i + 2]], w, h);
          if (x < 0 || y < 0 || x > w || y > h) outside++;
        }
        expect(outside, `${name} at ${open}, ${width} wide`).toBe(0);
      });
    }
  }
});

describe("loose petals", () => {
  const { from, to } = TIMELINE.petals;
  const { petals } = new Unwrap(arrange(MIXED), new Float32Array());

  test("40 of them sink as single allowed glyphs, and all are gone at the end", () => {
    expect(petals).toHaveLength(40);
    let most = 0;
    for (let t = 0; t <= to - from; t += 0.05) {
      const list = driftPetals(petals, t, petalBuffer());
      most = Math.max(most, list.length / PETAL_STRIDE);
      for (let i = 0; i < list.length; i += PETAL_STRIDE) {
        expect(Number.isInteger(list[i + 3])).toBe(true);
        expect(list[i + 3]).toBeGreaterThan(0);
        expect(list[i + 3]).toBeLessThan(GLYPH_COUNT);
      }
    }
    expect(most).toBeGreaterThan(30);
    expect(driftPetals(petals, to - from, petalBuffer())).toHaveLength(0);
  });

  test("they are the same every time", () => {
    const again = new Unwrap(arrange(MIXED), new Float32Array()).petals;
    expect(again).toEqual(petals);
  });
});
