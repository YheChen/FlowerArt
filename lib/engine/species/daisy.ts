import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix, type Rgb } from "../math";
import { ball, petal } from "../petal";
import type { Species } from "./types";

const DOME_LIGHT: Rgb = [1, 0.8, 0.15];
const DOME_DARK: Rgb = [0.85, 0.55, 0.05];

export const daisy: Species = {
  id: FLOWER.daisy,
  name: "daisy",
  plural: "daisies",
  headScale: 0.68,
  defaultColor: COLOR.white,
  colors: [COLOR.white, COLOR.yellow, COLOR.pink, COLOR.blush, COLOR.lilac, COLOR.purple, COLOR.peach, COLOR.coral, COLOR.red, COLOR.blue],
  // Strap petals around a yellow dome.
  build(mesh, at, { deep, light }, rng) {
    const rays = 22;
    for (let i = 0; i < rays; i++) {
      petal(mesh, at, {
        th: (i * Math.PI * 2) / rays,
        r0: 0.13,
        length: 0.5,
        width: 0.15,
        profile: "strap",
        a0: 0.35,
        a1: -0.25 + (rng() - 0.5) * 0.3,
        cup: 0.03,
        nu: 7,
        nv: 4,
        color: (u) => mix(deep, light, 0.3 + 0.7 * u),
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
