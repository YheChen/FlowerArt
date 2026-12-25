import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix, type Rgb } from "../math";
import { petal, spineReach } from "../petal";
import type { Species } from "./types";

const BUTTON: Rgb = [0.5, 0.62, 0.22];

export const ranunculus: Species = {
  id: FLOWER.ranunculus,
  name: "ranunculus",
  plural: "ranunculuses",
  headScale: 0.86,
  defaultColor: COLOR.peach,
  colors: [COLOR.peach, COLOR.white, COLOR.blush, COLOR.pink, COLOR.yellow, COLOR.coral, COLOR.red, COLOR.purple, COLOR.lilac, COLOR.blue],
  // Sixty paper-thin petals in rings around a green button. The rim of every ring is placed
  // directly, because the even spacing of the rims is what makes the flower.
  build(mesh, at, { deep, light }, rng) {
    const perRing = [4, 6, 8, 9, 10, 11, 12];
    const rings = perRing.length;
    for (let k = 0; k < rings; k++) {
      const t = k / (rings - 1);
      const rim = 0.045 + 0.575 * Math.pow(t, 0.9);
      const height = 0.36 - 0.4 * Math.pow(t, 2);
      const base = -0.2;
      const a0 = 0.3;
      const a1 = 2.3 - 1.75 * Math.pow(t, 1.6);
      const { out, up } = spineReach(a0, a1);
      const length = (height - base) / up;
      for (let i = 0; i < perRing[k]; i++) {
        const near = 1 + (rng() - 0.5) * 0.07;
        petal(mesh, at, {
          th: (i * Math.PI * 2) / perRing[k] + k * GOLDEN + (rng() - 0.5) * 0.2,
          r0: Math.max(0.02, rim * near - length * out),
          y0: base,
          length: length * near,
          width: ((Math.PI * 2) / perRing[k]) * rim * 2.1,
          profile: "cup",
          a0,
          a1: a1 + (rng() - 0.5) * 0.14,
          wrap: 1,
          minR: 0.05,
          ruffle: 0.01 + 0.02 * t,
          ruffleFreq: 3,
          phase: rng() * 6,
          nu: 7,
          nv: 7,
          color: (u) => {
            const tone = mix(deep, light, Math.min(1, 0.12 * t + Math.pow(u, 4)));
            return k === 0 && u > 0.6 ? BUTTON : tone;
          },
        });
      }
    }
  },
};
