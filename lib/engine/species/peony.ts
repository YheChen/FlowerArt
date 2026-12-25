import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix } from "../math";
import { petal } from "../petal";
import type { Species } from "./types";

export const peony: Species = {
  id: FLOWER.peony,
  name: "peony",
  plural: "peonies",
  headScale: 0.8,
  size: "large",
  defaultColor: COLOR.blush,
  colors: [COLOR.blush, COLOR.pink, COLOR.white, COLOR.coral, COLOR.red, COLOR.peach, COLOR.yellow, COLOR.lilac, COLOR.purple, COLOR.blue],
  // Many ruffled, notched petals of uneven length.
  build(mesh, at, { deep, light }, rng) {
    const count = 54;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      petal(mesh, at, {
        th: i * GOLDEN + (rng() - 0.5) * 0.7,
        r0: 0.02 + 0.1 * t,
        y0: 0.05 - 0.12 * t,
        length: (0.4 + 0.32 * t) * (0.88 + 0.24 * rng()),
        width: 0.3 + 0.5 * t,
        profile: "round",
        a0: 1.35 - 1.05 * t,
        a1: 1.95 - 1.15 * t + (rng() - 0.5) * 0.5,
        ease: 0.9,
        wrap: 0.85 - 0.3 * t,
        minR: 0.1,
        ruffle: 0.05 + 0.03 * (1 - t),
        ruffleFreq: 7,
        phase: rng() * 6,
        notch: 0.1,
        nu: 8,
        color: (u) => mix(deep, light, Math.min(1, 0.05 + 0.95 * Math.pow(u, 1.3))),
      });
    }
  },
};
