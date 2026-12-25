import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix, normalize, type Rgb, type Vec3 } from "../math";
import { compose, frame, place, type Frame, type Mesh } from "../mesh";
import { ball, petal, tube } from "../petal";
import type { Palette, Species } from "./types";

const BARK: Rgb = [0.5, 0.34, 0.26];
const POLLEN: Rgb = [1, 0.85, 0.4];

/** Heart-shaped tip: rounded corners and a notch in the middle. */
function heart(v: number): number {
  const notch = Math.max(0, 1 - Math.abs(v) * 2.4);
  return 1 - 0.3 * notch - 0.3 * Math.pow(Math.abs(v), 4);
}

function bloom(mesh: Mesh, at: Frame, turn: number, { deep, light }: Palette): void {
  // Narrow bases leave dark gaps, so the five petals can be counted.
  for (let i = 0; i < 5; i++) {
    petal(mesh, at, {
      th: turn + (i * Math.PI * 2) / 5,
      r0: 0.035,
      length: 0.27,
      width: 0.25,
      profile: "fan",
      a0: 0.42,
      a1: 0.02,
      cup: 0.03,
      edge: heart,
      nu: 6,
      nv: 8,
      color: (u, v) => mix(deep, light, Math.min(1, Math.max(0, u * 2.2 - 0.5)) * (1 - 0.3 * v * v)),
    });
  }
  for (let i = 0; i < 5; i++) {
    const a = turn + 0.63 + (i * Math.PI * 2) / 5;
    ball(mesh, at, [Math.cos(a) * 0.07, 0.1, Math.sin(a) * 0.07], 0.02, POLLEN, 1, 3);
  }
  ball(mesh, at, [0, 0.05, 0], 0.045, deep, 1, 4);
}

/** The branch bends one way and back. */
function branch(t: number): Vec3 {
  return [0.1 * Math.sin(t * 5.2), -0.55 + 1.85 * t, 0.06 * Math.sin(t * 7 + 1)];
}

export const cherryBlossom: Species = {
  id: FLOWER.cherryBlossom,
  name: "cherry blossom branch",
  plural: "cherry blossom branches",
  short: "cherry blossom",
  headScale: 0.95,
  lean: 0.35,
  sink: 0.55,
  size: "tall",
  defaultColor: COLOR.blush,
  colors: [COLOR.blush, COLOR.pink, COLOR.white, COLOR.lilac, COLOR.peach, COLOR.coral, COLOR.red, COLOR.purple, COLOR.yellow, COLOR.blue],
  // A short branch with seven notched blooms that climb around it, and a few buds.
  build(mesh, at, palette, rng) {
    const turn = rng() * Math.PI * 2;
    const spine: Vec3[] = [];
    for (let i = 0; i <= 8; i++) spine.push(place(at, ...branch(i / 8)));
    tube(mesh, spine, (u) => 0.042 - 0.028 * u, BARK, 5);
    for (let i = 0; i < 7; i++) {
      const a = turn + i * GOLDEN;
      const foot = branch(0.25 + 0.11 * i);
      const reach = 0.24 - 0.02 * i;
      const head: Vec3 = [foot[0] + Math.cos(a) * reach, foot[1] + 0.09, foot[2] + Math.sin(a) * reach];
      tube(mesh, [place(at, ...foot), place(at, ...head)], 0.013, BARK, 3);
      const look = normalize([Math.cos(a), 0.32 + 0.06 * i, Math.sin(a)]);
      bloom(mesh, compose(at, frame(look, head, 1)), rng() * 6, palette);
    }
    for (let i = 0; i < 5; i++) {
      const a = turn + 1 + i * 2.1;
      const foot = branch(0.62 + 0.095 * i);
      const reach = i === 4 ? 0 : 0.1;
      const bud: Vec3 = [foot[0] + Math.cos(a) * reach, foot[1] + 0.07, foot[2] + Math.sin(a) * reach];
      tube(mesh, [place(at, ...foot), place(at, ...bud)], 0.01, BARK, 3);
      ball(mesh, at, bud, 0.05, (u) => mix(palette.deep, palette.light, 0.45 - u * 0.4), 1.4, 4);
    }
  },
};
