import type { GreenName } from "@/lib/bouquet/types";
import { shapeFor, sprigPoses } from "./layout";
import { GOLDEN, lerp, mix, normalize, type Rgb, type Vec3 } from "./math";
import { compose, frame, IDENTITY, place, type Frame, type Mesh } from "./mesh";
import { ball, petal, tube } from "./petal";
import type { Rng } from "./rng";

const LEAF_DARK: Rgb = [0.11, 0.34, 0.16];
const LEAF_LIGHT: Rgb = [0.46, 0.76, 0.36];
const LEAF_RIB: Rgb = [0.72, 0.9, 0.55];
const EUCALYPTUS_DARK: Rgb = [0.16, 0.34, 0.33];
const EUCALYPTUS_LIGHT: Rgb = [0.62, 0.82, 0.74];
const FERN_DARK: Rgb = [0.1, 0.32, 0.1];
const FERN_LIGHT: Rgb = [0.55, 0.85, 0.35];
const TWIG: Rgb = [0.4, 0.58, 0.36];
const BREATH: Rgb = [1, 1, 0.97];

/**
 * Leaves around the collar of the wrapper. They come in three kinds: some hang over the
 * paper, some stand behind its rim and a few reach up between the heads. Length and angle
 * vary, so the paper shows between them.
 */
export function addLeaves(mesh: Mesh, count: number, rng: Rng): void {
  const { width } = shapeFor(count);
  const size = 0.45 + 0.55 * width;
  const leaves = Math.round(lerp(8, 20, (width - 0.55) / 0.45));
  for (let i = 0; i < leaves; i++) {
    const kind = i % 5 === 0 ? "over" : i % 5 < 4 ? "rim" : "tall";
    const long = rng();
    petal(mesh, frame([0, 1, 0], [0, -0.62, 0], 1), {
      th: i * GOLDEN + 0.4 + (rng() - 0.5) * 0.5,
      r0: (kind === "tall" ? 0.3 : 0.46) * width,
      length: (kind === "tall" ? 1.15 : kind === "over" ? 0.95 : 0.72) * (0.85 + 0.4 * long) * size,
      width: 0.3 + 0.14 * rng(),
      profile: "pointed",
      a0: kind === "over" ? 0.35 : 0.6 + 0.4 * rng(),
      a1: kind === "over" ? -0.6 : kind === "rim" ? 0.15 + 0.7 * rng() : 0.5,
      cup: 0.1,
      ruffle: 0.02,
      ruffleFreq: 5,
      phase: rng() * 6,
      nu: 10,
      nv: 6,
      color: (u, v) => {
        if (Math.abs(v) < 0.1) return LEAF_RIB;
        const vein = 0.5 + 0.5 * Math.sin(u * 30 - Math.abs(v) * 7);
        return mix(LEAF_DARK, LEAF_LIGHT, 0.12 + 0.5 * u + 0.38 * vein * vein);
      },
    });
  }
}

/** Points along a stem that bends down under its own weight. */
function arch(length: number, bend: number, steps: number): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push([bend * t * t * length, t * length * (1 - 0.18 * bend * t), 0]);
  }
  return points;
}

function addEucalyptus(mesh: Mesh, count: number, rng: Rng): void {
  for (const { at: foot, up, toDome } of sprigPoses(count, count < 4 ? 4 : 7, 0.6)) {
    const at = compose(frame(up, foot, 1), spin(rng() * Math.PI * 2));
    const length = toDome + 0.42 + 0.26 * rng();
    const spine = arch(length, 0.22, 6);
    const world: Vec3[] = [];
    for (const p of spine) world.push(place(at, ...p));
    tube(mesh, world, 0.014, TWIG, 3);
    const pairs = 6;
    for (let k = 0; k < pairs; k++) {
      const t = 0.3 + (0.7 * k) / (pairs - 1);
      const s = Math.min(5, Math.floor(t * 6));
      const f = t * 6 - s;
      const p: Vec3 = [lerp(spine[s][0], spine[s + 1][0], f), lerp(spine[s][1], spine[s + 1][1], f), 0];
      const size = 0.2 * (1 - 0.45 * (k / (pairs - 1)));
      for (let side = 0; side < (k === pairs - 1 ? 1 : 2); side++) {
        petal(mesh, compose(at, frame([0, 1, 0], p, 1)), {
          th: k * 1.57 + side * Math.PI + 0.3,
          r0: 0.01,
          length: size,
          width: size * 1.05,
          profile: "round",
          a0: k === pairs - 1 ? 1.3 : 0.75,
          a1: k === pairs - 1 ? 1.2 : 0.35,
          cup: 0.02,
          nu: 4,
          nv: 4,
          color: (u, v) => mix(EUCALYPTUS_DARK, EUCALYPTUS_LIGHT, 0.2 + 0.6 * u + 0.2 * Math.abs(v)),
        });
      }
    }
  }
}

function addFern(mesh: Mesh, count: number, rng: Rng): void {
  for (const { at: foot, up, toDome } of sprigPoses(count, count < 4 ? 4 : 7, 2.1, 0.32)) {
    // Fronds stand on edge, so their leaflets show from the side and not only from above.
    const side = rng() < 0.5 ? 1 : -1;
    const at = compose(frame(up, foot, 1), spin(Math.atan2(-up[2], up[0]) + side * (1.1 + 0.4 * rng())));
    const length = toDome + 0.6 + 0.28 * rng();
    const spine = arch(length, 0.35, 7);
    const world: Vec3[] = [];
    for (const p of spine) world.push(place(at, ...p));
    tube(mesh, world, 0.012, TWIG, 3);
    const leaflets = 9;
    for (let k = 0; k < leaflets; k++) {
      const t = 0.28 + (0.7 * k) / (leaflets - 1);
      const s = Math.min(6, Math.floor(t * 7));
      const f = t * 7 - s;
      const p: Vec3 = [lerp(spine[s][0], spine[s + 1][0], f), lerp(spine[s][1], spine[s + 1][1], f), 0];
      const size = 0.34 * Math.sin(Math.PI * (0.25 + 0.7 * (k / (leaflets - 1))));
      for (const side of [1, -1]) {
        petal(mesh, compose(at, frame(normalize([0.35, 1, 0]), p, 1)), {
          th: (side * Math.PI) / 2,
          length: size,
          width: 0.1,
          profile: "pointed",
          a0: 0.55,
          a1: 0.05,
          nu: 4,
          nv: 2,
          color: (u) => mix(FERN_DARK, FERN_LIGHT, 0.15 + 0.75 * u),
        });
      }
    }
  }
}

function addBabysBreath(mesh: Mesh, count: number, rng: Rng): void {
  for (const { at: foot, up, toDome } of sprigPoses(count, count < 4 ? 8 : 15, 4.4)) {
    const at = compose(frame(up, foot, 1), spin(rng() * Math.PI * 2));
    const fork = toDome + 0.1 + 0.18 * rng();
    tube(mesh, [place(at, 0, 0, 0), place(at, 0, fork, 0)], 0.009, TWIG, 3);
    for (let k = 0; k < 7; k++) {
      const a = k * GOLDEN;
      const out = 0.05 + 0.15 * Math.sqrt(k / 7);
      const tip: Vec3 = [Math.cos(a) * out, fork + 0.3 - 0.5 * out + 0.08 * rng(), Math.sin(a) * out];
      if (k % 2 === 0) tube(mesh, [place(at, 0, fork, 0), place(at, ...tip)], 0.006, TWIG, 3);
      ball(mesh, at, tip, 0.036 + 0.012 * rng(), BREATH, 0.9, 3);
    }
  }
}

function spin(a: number): Frame {
  const m = new Float64Array(IDENTITY);
  m[0] = Math.cos(a);
  m[2] = Math.sin(a);
  m[8] = -Math.sin(a);
  m[10] = Math.cos(a);
  return m;
}

export function addGreens(mesh: Mesh, greens: readonly GreenName[], count: number, rngFor: (name: GreenName) => Rng): void {
  if (greens.includes("eucalyptus")) addEucalyptus(mesh, count, rngFor("eucalyptus"));
  if (greens.includes("fern")) addFern(mesh, count, rngFor("fern"));
  if (greens.includes("babysbreath")) addBabysBreath(mesh, count, rngFor("babysbreath"));
}
