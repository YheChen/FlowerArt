import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix, scaleRgb, type Rgb } from "../math";
import { ball, petal } from "../petal";
import type { Species } from "./types";

const DOME_LIGHT: Rgb = [1, 0.8, 0.15];
const DOME_DARK: Rgb = [0.85, 0.55, 0.05];

export const daisy: Species = {
  id: FLOWER.daisy,
  name: "daisy",
  plural: "daisies",
  headScale: 0.8,
  defaultColor: COLOR.white,
  colors: [COLOR.white, COLOR.yellow, COLOR.pink, COLOR.blush, COLOR.lilac, COLOR.purple, COLOR.peach, COLOR.coral, COLOR.red, COLOR.blue],
  // Strap petals around a yellow dome.
  build(mesh, at, { deep, light }, rng) {
    const rays = 22;
    const shadow = scaleRgb(deep, 0.75);
    for (let i = 0; i < rays; i++) {
      const under = i % 2;
      petal(mesh, at, {
        th: (i * Math.PI * 2) / rays + (rng() - 0.5) * 0.05,
        r0: 0.13,
        y0: -0.05 * under,
        length: 0.52 - 0.05 * under + 0.04 * rng(),
        width: 0.135,
        profile: "strap",
        a0: 0.35 - 0.2 * under,
        a1: -0.22 + (rng() - 0.5) * 0.3,
        // The rounded back of every ray catches its own light, so rays stay apart.
        cup: -0.05,
        twist: 0.012,
        nu: 7,
        nv: 4,
        color: (u, v) => mix(under ? mix(shadow, light, 0.45) : light, shadow, Math.max(0, 0.75 - u * 2.6) + 0.55 * v * v),
      });
    }
    const florets = 60;
    for (let i = 0; i < florets; i++) {
      const r = 0.16 * Math.sqrt(i / florets);
      const a = i * GOLDEN;
      ball(mesh, at, [r * Math.cos(a), 0.07 - 1.5 * r * r, r * Math.sin(a)], 0.022, i % 2 ? DOME_LIGHT : DOME_DARK, 1, 3);
    }
  },
};
