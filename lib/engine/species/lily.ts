import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { mix, type Rgb } from "../math";
import { ball, petal } from "../petal";
import type { Species } from "./types";

const FRECKLE: Rgb = [0.35, 0.05, 0.12];
const THROAT: Rgb = [0.6, 0.8, 0.3];
const FILAMENT: Rgb = [0.75, 0.85, 0.5];
const ANTHER: Rgb = [0.62, 0.27, 0.08];
const SIXTH = 1.0472;

export const lily: Species = {
  id: FLOWER.lily,
  name: "lily",
  plural: "lilies",
  headScale: 0.72,
  defaultColor: COLOR.pink,
  colors: [COLOR.pink, COLOR.white, COLOR.peach, COLOR.yellow, COLOR.coral, COLOR.blush, COLOR.red, COLOR.lilac, COLOR.purple, COLOR.blue],
  // Six recurved pointed petals with freckles, and six stamens.
  build(mesh, at, { deep, light }) {
    for (let i = 0; i < 6; i++) {
      const outer = i % 2;
      petal(mesh, at, {
        th: i * SIXTH,
        r0: 0.03,
        y0: -0.22 - 0.02 * outer,
        length: 1.12,
        width: outer ? 0.34 : 0.46,
        profile: "pointed",
        a0: 1.25,
        a1: -0.95,
        ease: 1.15,
        wrap: 0.25,
        cup: 0.1,
        ruffle: 0.03,
        ruffleFreq: 5,
        phase: i,
        nu: 16,
        nv: 10,
        color: (u, v) => {
          let c = mix(deep, light, Math.min(1, Math.abs(v) + 0.05));
          const freckled = u > 0.15 && u < 0.62 && Math.sin(u * 47 + i) * Math.sin(v * 9 + u * 21) > 0.62;
          if (freckled) c = mix(c, FRECKLE, 0.75);
          return u < 0.2 ? mix(THROAT, c, u * 5) : c;
        },
      });
    }
    for (let i = 0; i < 6; i++) {
      const a = i * SIXTH + 0.5;
      petal(mesh, at, {
        th: a,
        r0: 0.01,
        y0: -0.1,
        length: 0.62,
        width: 0.03,
        profile: "strap",
        a0: 1.4,
        a1: 0.7,
        nu: 5,
        nv: 1,
        color: () => FILAMENT,
      });
      ball(mesh, at, [Math.cos(a) * 0.29, 0.44, Math.sin(a) * 0.29], 0.05, ANTHER, 0.6, 4);
    }
  },
};
