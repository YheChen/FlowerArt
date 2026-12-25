import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { mix, type Rgb } from "../math";
import { ball, petal } from "../petal";
import type { Species } from "./types";

const MAGENTA: Rgb = [0.86, 0.1, 0.45];
const WINE: Rgb = [0.5, 0.03, 0.22];
const GOLD: Rgb = [1, 0.78, 0.2];
const COLUMN: Rgb = [1, 0.97, 0.9];

export const orchid: Species = {
  id: FLOWER.orchid,
  name: "orchid",
  plural: "orchids",
  headScale: 0.86,
  defaultColor: COLOR.white,
  colors: [COLOR.white, COLOR.pink, COLOR.lilac, COLOR.purple, COLOR.yellow, COLOR.blush, COLOR.peach, COLOR.coral, COLOR.red, COLOR.blue],
  // Three sepals behind two broad petals, and one lip in a contrasting color.
  build(mesh, at, { deep, light }) {
    // Orchids have a top and a bottom. This is the direction inside the flower that points up.
    const top = Math.atan2(at[6], at[4]);
    // Veins fan out from the middle, and the rim is a little darker, so white petals keep a shape.
    const veined = (strength: number, rim: number) => (u: number, v: number) => {
      const vein = Math.pow(Math.cos(v * Math.PI * 3), 4) * Math.max(0, 1 - u * 0.85) * strength;
      return mix(light, deep, Math.min(1, Math.max(0, 0.85 - u * 2) + vein + rim * Math.pow(Math.abs(v), 4)));
    };
    for (const turn of [0, 2.2, -2.2]) {
      petal(mesh, at, {
        th: top + turn,
        r0: 0.03,
        y0: -0.06,
        length: turn === 0 ? 0.6 : 0.58,
        width: 0.38,
        profile: "cup",
        a0: 0.22,
        a1: -0.18,
        cup: 0.05,
        nu: 8,
        nv: 6,
        color: veined(0.5, 0.75),
      });
    }
    for (const side of [1, -1]) {
      petal(mesh, at, {
        th: top + side * 1.28,
        r0: 0.02,
        y0: 0.05,
        length: 0.66,
        width: 0.86,
        profile: "round",
        a0: 0.45,
        a1: -0.75,
        cup: -0.09,
        ruffle: 0.035,
        ruffleFreq: 4,
        phase: side,
        nu: 9,
        nv: 12,
        color: veined(0.85, 0.3),
      });
    }
    // The lip has to stand out, so magenta flowers get a golden one.
    const warm = deep[0] > 0.45 && deep[2] > deep[1] * 1.5 && light[1] < 0.8;
    const lip = warm ? GOLD : MAGENTA;
    const dark = warm ? MAGENTA : WINE;
    petal(mesh, at, {
      th: top + Math.PI,
      r0: 0.02,
      y0: 0.1,
      length: 0.4,
      width: 0.3,
      profile: "fan",
      a0: 0.95,
      a1: -0.75,
      edge: (v) => 0.72 + 0.28 * Math.abs(v),
      nu: 7,
      nv: 6,
      color: (u, v) => mix(dark, lip, Math.min(1, u * 1.2 + Math.abs(v) * 0.3)),
    });
    for (const side of [1, -1]) {
      petal(mesh, at, {
        th: top + Math.PI + side * 0.95,
        r0: 0.03,
        y0: 0.08,
        length: 0.24,
        width: 0.2,
        profile: "round",
        a0: 1.0,
        a1: 1.7,
        wrap: 0.5,
        nu: 5,
        nv: 4,
        color: (u) => mix(dark, lip, u),
      });
    }
    ball(mesh, at, [0, 0.16, 0], 0.06, COLUMN, 1.2, 5);
    ball(mesh, at, [-Math.cos(top) * 0.07, 0.15, -Math.sin(top) * 0.07], 0.045, GOLD, 1, 4);
  },
};
