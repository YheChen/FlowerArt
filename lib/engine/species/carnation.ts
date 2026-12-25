import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix, scaleRgb, type Rgb } from "../math";
import { petal, spineReach, tube } from "../petal";
import { place } from "../mesh";
import type { Species } from "./types";

const CALYX: Rgb = [0.36, 0.58, 0.34];

/** Saw teeth along the edge. */
function teeth(v: number, count: number, phase: number): number {
  const x = (v * 0.5 + 0.5) * count + phase;
  return Math.abs((x - Math.floor(x)) * 2 - 1);
}

export const carnation: Species = {
  id: FLOWER.carnation,
  name: "carnation",
  plural: "carnations",
  headScale: 0.84,
  defaultColor: COLOR.pink,
  colors: [COLOR.pink, COLOR.red, COLOR.coral, COLOR.white, COLOR.blush, COLOR.peach, COLOR.yellow, COLOR.lilac, COLOR.purple, COLOR.blue],
  // Forty ruffled fans with toothed, pale edges, in five tiers above a green calyx. The
  // tiers line the teeth up into jagged rings, which is how a carnation looks from afar.
  build(mesh, at, { deep, light }, rng) {
    const perTier = [3, 6, 8, 10, 13];
    const shadow = scaleRgb(deep, 0.75);
    for (let k = 0; k < perTier.length; k++) {
      const t = k / (perTier.length - 1);
      const rim = 0.1 + 0.54 * t;
      const height = 0.4 - 0.42 * Math.pow(t, 1.5);
      const base = -0.14;
      const a0 = 1.5 - 0.85 * t;
      const a1 = 1.25 - 1.45 * t;
      const { out, up } = spineReach(a0, a1, 1.3);
      for (let i = 0; i < perTier[k]; i++) {
        const near = 1 + (rng() - 0.5) * 0.14;
        const length = ((height - base) / up) * near;
        const phase = rng() * 6;
        petal(mesh, at, {
          th: (i * Math.PI * 2) / perTier[k] + k * GOLDEN + (rng() - 0.5) * 0.25,
          r0: Math.max(0.015, rim * near - length * out),
          y0: base,
          length,
          width: ((Math.PI * 2) / perTier[k]) * (rim + 0.04) * 1.55,
          profile: "fan",
          a0,
          a1: a1 + (rng() - 0.5) * 0.3,
          ease: 1.3,
          wrap: 0.75,
          minR: 0.1,
          ruffle: 0.05 + 0.03 * t,
          ruffleFreq: 8,
          phase,
          edge: (v) => 1 - 0.2 * teeth(v, 4, phase),
          nu: 7,
          nv: 16,
          color: (u) => (u > 0.84 ? light : mix(shadow, mix(deep, light, 0.35), Math.pow(u / 0.84, 2))),
        });
      }
    }
    tube(
      mesh,
      [place(at, 0, -0.5, 0), place(at, 0, -0.32, 0), place(at, 0, -0.1, 0)],
      (u) => (0.05 + 0.07 * u) * 0.84,
      CALYX,
    );
  },
};
