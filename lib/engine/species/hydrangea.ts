import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix, scaleRgb, type Rgb, type Vec3 } from "../math";
import { compose, frame } from "../mesh";
import { ball, petal } from "../petal";
import type { Species } from "./types";

const EYE: Rgb = [0.98, 0.95, 0.72];

export const hydrangea: Species = {
  id: FLOWER.hydrangea,
  name: "hydrangea",
  plural: "hydrangeas",
  headScale: 0.95,
  size: "large",
  defaultColor: COLOR.blue,
  colors: [COLOR.blue, COLOR.lilac, COLOR.pink, COLOR.white, COLOR.purple, COLOR.blush, COLOR.red, COLOR.coral, COLOR.peach, COLOR.yellow],
  // 45 florets with four petals each, spread over a ball.
  build(mesh, at, { deep, light }, rng) {
    const count = 45;
    const grown = 0.74 + 0.26 * mesh.bloom;
    const gap = scaleRgb(deep, 0.6);
    ball(mesh, at, [0, -0.02, 0], 0.41 * grown, gap, 0.92, 8);
    for (let i = 0; i < count; i++) {
      const polar = Math.acos(1 - (1.7 * (i + 0.5)) / count);
      const a = i * GOLDEN;
      const d: Vec3 = [Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a)];
      // Every other floret sits a little higher, which leaves dark gaps between them.
      const r = (0.45 + (i % 2) * 0.05 + 0.02 * rng()) * grown;
      const floret = compose(at, frame(d, [d[0] * r, d[1] * r * 0.92, d[2] * r], grown));
      const turn = rng() * Math.PI;
      const tint = i % 3 === 0 ? 0.72 : 1;
      for (let k = 0; k < 4; k++) {
        petal(mesh, floret, {
          th: turn + (k * Math.PI) / 2,
          r0: 0.02,
          length: 0.165,
          width: 0.17,
          profile: "round",
          a0: 0.3,
          a1: -0.3,
          twist: 0.018,
          nu: 4,
          nv: 4,
          color: (u, v) => mix(gap, light, tint * Math.min(0.92, 0.1 + 1.2 * u) * (1 - 0.6 * Math.pow(Math.abs(v), 2.5))),
        });
      }
      ball(mesh, floret, [0, 0.03, 0], 0.03, EYE, 1, 2);
    }
  },
};
