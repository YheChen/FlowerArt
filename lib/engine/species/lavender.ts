import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { mix, normalize, type Rgb } from "../math";
import { compose, frame, place, type Frame, type Mesh } from "../mesh";
import { ball, tube } from "../petal";
import type { Rng } from "../rng";
import type { Palette, Species } from "./types";

const STALK: Rgb = [0.42, 0.6, 0.38];

function spike(mesh: Mesh, at: Frame, whorls: number, length: number, { deep, light }: Palette, rng: Rng): void {
  const grown = 0.75 + 0.25 * mesh.bloom;
  tube(mesh, [place(at, 0, -0.55, 0), place(at, 0, 0.1, 0), place(at, 0, length * 0.97, 0)], 0.017, STALK, 4);
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    // The lowest whorl sits apart from the others, as it does on the real plant.
    const y = w === 0 ? -0.04 : length * (0.06 + 0.94 * t);
    const buds = w === whorls - 1 ? 3 : 6;
    const slim = 1 - 0.45 * t * t;
    for (let i = 0; i < buds; i++) {
      const a = ((i + (w % 2) * 0.5) * Math.PI * 2) / buds + rng() * 0.25;
      const r = (buds === 3 ? 0.02 : 0.062 * slim) * grown;
      // Buds point up and out, so every whorl is a small crown with a dark gap below it.
      const bud = frame(normalize([Math.cos(a), 1.15, Math.sin(a)]), [r * Math.cos(a), y, r * Math.sin(a)], 1);
      const bright = rng();
      ball(
        mesh,
        compose(at, bud),
        [0, 0.045 * slim, 0],
        0.036 * slim * grown,
        (u) => mix(light, deep, Math.min(1, u * 1.7 - 0.15 * bright)),
        1.9,
        3,
      );
    }
  }
}

export const lavender: Species = {
  id: FLOWER.lavender,
  name: "lavender sprig",
  plural: "lavender sprigs",
  short: "lavender",
  headScale: 1,
  lean: 0.35,
  sink: 0.42,
  size: "tall",
  defaultColor: COLOR.purple,
  colors: [COLOR.purple, COLOR.lilac, COLOR.blue, COLOR.white, COLOR.pink, COLOR.blush, COLOR.coral, COLOR.peach, COLOR.yellow, COLOR.red],
  // Small buds in whorls along three spikes, one tall and two shorter.
  build(mesh, at, palette, rng) {
    spike(mesh, at, 8, 1.12, palette, rng);
    const turn = rng() * Math.PI * 2;
    for (const side of [0, 1]) {
      const a = turn + side * (Math.PI + 0.5);
      const lean = frame(normalize([Math.cos(a) * 0.36, 1, Math.sin(a) * 0.36]), [Math.cos(a) * 0.13, -0.16 - side * 0.08, Math.sin(a) * 0.13], 1);
      spike(mesh, compose(at, lean), 6, 0.8 - side * 0.1, palette, rng);
    }
  },
};
