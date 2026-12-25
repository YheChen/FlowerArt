import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { mix, type Rgb } from "../math";
import { petal } from "../petal";
import type { Species } from "./types";

const THROAT: Rgb = [0.95, 0.85, 0.35];

export const tulip: Species = {
  id: FLOWER.tulip,
  name: "tulip",
  plural: "tulips",
  headScale: 0.86,
  lean: 0.45,
  size: "tall",
  defaultColor: COLOR.coral,
  colors: [COLOR.coral, COLOR.red, COLOR.yellow, COLOR.pink, COLOR.purple, COLOR.white, COLOR.peach, COLOR.blush, COLOR.lilac, COLOR.blue],
  // Six strongly wrapped petals in two whorls, with a yellow base.
  build(mesh, at, { deep, light }) {
    for (let i = 0; i < 6; i++) {
      const inner = i > 2 ? 1 : 0;
      petal(mesh, at, {
        th: i * 2.0944 + (inner ? 1.047 : 0),
        r0: 0.03,
        y0: -0.3,
        length: 1.02,
        width: 0.66,
        profile: "cup",
        a0: 0.25 + 0.1 * (1 - inner),
        // Outer tips flare a little, so the cup has a crown and not just a rim.
        a1: 1.95 - 0.18 * inner - 0.16 * (1 - inner),
        ease: 0.42,
        wrap: 0.92,
        minR: 0.1,
        ruffle: 0.012,
        ruffleFreq: 3,
        phase: i,
        nu: 14,
        nv: 10,
        color: (u, v) =>
          mix(mix(deep, light, Math.pow(Math.abs(v), 1.6) * 0.75 + u * 0.35), THROAT, Math.max(0, 0.35 - u * 2.2)),
      });
    }
  },
};
