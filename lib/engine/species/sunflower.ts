import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { GOLDEN, mix, type Rgb } from "../math";
import { ball, petal } from "../petal";
import type { Species } from "./types";

const SEED_YOUNG: Rgb = [0.42, 0.42, 0.12];
const SEED_DARK: Rgb = [0.32, 0.17, 0.06];
const SEED_LIGHT: Rgb = [0.58, 0.34, 0.1];

export const sunflower: Species = {
  id: FLOWER.sunflower,
  name: "sunflower",
  plural: "sunflowers",
  headScale: 0.74,
  size: "large",
  defaultColor: COLOR.yellow,
  colors: [COLOR.yellow, COLOR.peach, COLOR.coral, COLOR.red, COLOR.white, COLOR.pink, COLOR.blush, COLOR.lilac, COLOR.purple, COLOR.blue],
  // Ray petals around a seed disc laid out by phyllotaxis.
  build(mesh, at, { deep, light }, rng) {
    const rays = 34;
    for (let i = 0; i < rays; i++) {
      const back = i % 2;
      petal(mesh, at, {
        th: (i * Math.PI * 2) / rays + (rng() - 0.5) * 0.08,
        r0: 0.3,
        y0: -0.02 * back,
        length: 0.5 + 0.1 * rng(),
        width: 0.2,
        profile: "pointed",
        a0: 0.35 - 0.3 * back,
        a1: -0.05 + (rng() - 0.5) * 0.5,
        cup: 0.05,
        nu: 7,
        nv: 4,
        color: (u, v) => mix(deep, light, u * 0.8 + 0.2 * Math.abs(v)),
      });
    }
    const seeds = 150;
    for (let i = 0; i < seeds; i++) {
      const r = 0.345 * Math.sqrt(i / seeds);
      const a = i * GOLDEN;
      const color = i < 50 ? SEED_YOUNG : i % 3 ? SEED_DARK : SEED_LIGHT;
      ball(mesh, at, [r * Math.cos(a), 0.07 - 0.25 * r * r, r * Math.sin(a)], 0.027, color, 1, 3);
    }
  },
};
