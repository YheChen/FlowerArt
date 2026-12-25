import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix } from "../math";
import { petal } from "../petal";
import type { Species } from "./types";

export const rose: Species = {
  id: FLOWER.rose,
  name: "rose",
  plural: "roses",
  headScale: 0.8,
  defaultColor: COLOR.red,
  colors: [COLOR.red, COLOR.pink, COLOR.blush, COLOR.white, COLOR.yellow, COLOR.coral, COLOR.peach, COLOR.lilac, COLOR.purple, COLOR.blue],
  // Spiral petals. The core is tight and wrapped, the outer ones roll back.
  build(mesh, at, { deep, light }, rng) {
    const count = 26;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const jitter = rng() - 0.5;
      petal(mesh, at, {
        th: i * GOLDEN + jitter * 0.2,
        r0: 0.015 + 0.12 * t,
        y0: 0.06 - 0.1 * t,
        length: 0.5 + 0.18 * t,
        width: 0.42 + 0.62 * t,
        profile: "round",
        a0: 1.45 - 0.75 * t,
        a1: 1.75 - 1.65 * t * t,
        ease: 1.6,
        wrap: 1 - 0.45 * t,
        minR: 0.07,
        ruffle: 0.015 + 0.03 * t,
        ruffleFreq: 4,
        phase: rng() * 6,
        color: (u) => mix(deep, light, Math.min(1, 0.1 + 0.35 * t + 0.6 * u * u * (0.6 + 0.4 * t))),
      });
    }
  },
};
