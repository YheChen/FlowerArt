import { describe, expect, test } from "vitest";
import { FLOWER, GREEN } from "@/lib/bouquet/ids";
import type { GreenName } from "@/lib/bouquet/types";
import { buildBouquet, type Arrangement } from "@/lib/engine/bouquet";
import { PITCH_MIN } from "@/lib/engine/camera";
import { rasterize } from "@/lib/engine/cpu";
import { PETAL_STRIDE, driftPetals, petalBuffer } from "@/lib/engine/drift";
import { blendWeights } from "@/lib/engine/gl/mesh-buffers";
import { GLYPH_COUNT } from "@/lib/engine/glyphs";
import { chooseGrid } from "@/lib/engine/grid";
import { Mesh, type MeshData } from "@/lib/engine/mesh";
import { withLetter, viewScene, type Picture } from "@/lib/engine/scene";
import { KEYFRAMES, TIMELINE, Unwrap, openAt } from "@/lib/engine/unwrap";
import { CAMERA_DISTANCE, SUB_X, SUB_Y, viewMatrix, type View } from "@/lib/engine/view";
import { addRibbon, addWrapper, paperOpen, type Tones } from "@/lib/engine/wrapper";
import { LONG_MESSAGE } from "../long-message";
import { MIXED, arrange, many, testView } from "./engine-fixtures";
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

  test("the paper folds back in front first, and the sheet stays in one piece", () => {
    const halfway = (angle: number): number => {
      let t = 0;
      while (paperOpen(angle, openAt(t)) < 0.5) t += 0.01;
      return t;
    };
    const front = halfway(Math.PI / 2);
    const back = halfway(-Math.PI / 2);
    for (const side of [halfway(0), halfway(Math.PI)]) {
      expect(side).toBeGreaterThan(front);
      expect(side).toBeLessThan(back);
    }
    // The table in the plan has the paper moving from 0.6 to 2.4 seconds.
    expect(front).toBeGreaterThan(0.6);
    expect(back).toBeLessThan(2.4);

    const places = 120;
    for (let t = 0; t < 2.5; t += 0.05) {
      for (let i = 0; i < places; i++) {
        const here = paperOpen((i / places) * 2 * Math.PI, openAt(t));
        const next = paperOpen(((i + 1) / places) * 2 * Math.PI, openAt(t));
        expect(Math.abs(next - here)).toBeLessThan(0.06);
      }
    }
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

/** The positions the graphics card would draw when the parcel is this far open. */
function blended(frames: Float32Array[], open: number, out: Float32Array): Float32Array {
  const last = frames.length - 1;
  const k = Math.min(last - 1, Math.floor(open * last));
  const [a, b, c, d] = [Math.max(0, k - 1), k, k + 1, Math.min(last, k + 2)].map((slot) => frames[slot]);
  const w = blendWeights(open * last - k);
  for (let i = 0; i < out.length; i++) out[i] = a[i] * w[0] + b[i] * w[1] + c[i] * w[2] + d[i] * w[3];
  return out;
}

test("the lining stays inside the paper until the mouth is open, also between two keyframes", () => {
  // The lining is a lighter version of the paper, so with red paper only the lining has any green.
  const red: Tones = { deep: [1, 0, 0], light: [1, 0, 0] };
  const blue: Tones = { deep: [0, 0, 1], light: [0, 0, 1] };
  const frames: Float32Array[] = [];
  let parcel!: MeshData;
  for (let slot = 0; slot < KEYFRAMES; slot++) {
    const mesh = new Mesh();
    addWrapper(mesh, slot / (KEYFRAMES - 1), 1, red, 0.3);
    addRibbon(mesh, slot / (KEYFRAMES - 1), blue);
    parcel = mesh.finish();
    frames.push(parcel.positions);
  }
  const positions = new Float32Array(parcel.positions.length);
  for (let open = 0; open < 0.26; open += 0.02) {
    blended(frames, open, positions);
    for (let side = 0; side < 8; side++) {
      // From below, nobody can look into the mouth.
      const { color } = rasterize({ ...parcel, positions }, testView({ yaw: (side * Math.PI) / 4, pitch: PITCH_MIN }), 120, 70);
      let paper = 0;
      let lining = 0;
      for (let i = 0; i < color.length; i += 3) {
        if (color[i + 1] > 0) lining++;
        else if (color[i] > 0) paper++;
      }
      // A few samples deep in the dark seams between two pleats do not show.
      expect(lining / paper, `side ${side}, ${open.toFixed(2)} open`).toBeLessThan(0.01);
    }
  }
});

/** How many points of a mesh are outside of a picture of `w` by `h` samples. */
function countOutside(positions: Float32Array, view: View, w: number, h: number): number {
  const m = viewMatrix(view);
  let outside = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    const depth = CAMERA_DISTANCE - (m[8] * x + m[9] * y + m[10] * z + m[11]);
    const zoom = (view.scale * CAMERA_DISTANCE) / depth;
    if (Math.abs(m[0] * x + m[1] * y + m[2] * z + m[3]) * zoom > w / 2) outside++;
    else if (Math.abs(m[4] * x + m[5] * y + m[6] * z + m[7]) * zoom > h / 2) outside++;
  }
  return outside;
}

test("the picture holds everything from the first shake to the open bouquet", () => {
  const next = testRng(8);
  const cases: [string, Arrangement, string][] = [
    ["one lily", arrange(many(FLOWER.lily, 1)), ""],
    ["12 daisies", arrange(many(FLOWER.daisy, 12)), "Happy birthday!"],
    ["15 lilies", arrange(many(FLOWER.lily, 15), { greens }), LONG_MESSAGE],
    ["random 1", randomBouquet(next), ""],
    ["random 2", randomBouquet(next), LONG_MESSAGE],
  ];
  for (const [name, arrangement, message] of cases) {
    const scene = withLetter(buildBouquet(arrangement), { v: 1, to: "", from: "", message, ...arrangement });
    const unwrap = new Unwrap(arrangement, scene.mesh.positions);
    while (unwrap.prepare() >= 0);
    const positions = new Float32Array(scene.mesh.positions.length);
    unwrap.start();
    for (let t = 0; t < TIMELINE.turn.from; t += 0.07) {
      const { open, roll } = unwrap.moment;
      blended(unwrap.frames, open, positions);
      for (const [width, height, dpr] of [[1440, 900, 1], [390, 844, 2]]) {
        const picture: Picture = { ...chooseGrid(width, height, dpr), dpr, top: 0, bottom: 0 };
        const view = viewScene(scene, picture, null, { yaw: 0, pitch: 0.22, roll, fit: unwrap.fitAt(open, scene.fit) });
        const outside = countOutside(positions, view, picture.cols * SUB_X, picture.rows * SUB_Y);
        expect(outside, `${name} after ${t.toFixed(2)} s, ${width} wide`).toBe(0);
      }
      unwrap.step(0.07);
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
