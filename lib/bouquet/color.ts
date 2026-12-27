import { clamp01, hexToRgb, lerp } from "@/lib/engine/math";
import type { CustomColor } from "./ids";
import type { TonePair } from "./types";

/**
 * Colors that somebody picked instead of taking one from a list. Each one is a number like the
 * ids of the lists: 0x1000000 plus its RGB value. That is far above every id, in links as well.
 */
const FIRST = 0x1000000;

export const isCustom = (id: number): id is CustomColor => Number.isInteger(id) && id >= FIRST && id < 2 * FIRST;

/** From "#rrggbb", which is what a color picker gives. */
export function customColor(hex: string): CustomColor {
  return (FIRST + Number.parseInt(hex.slice(1), 16)) as CustomColor;
}

export function hexOf(color: CustomColor): string {
  return `#${(color - FIRST).toString(16).padStart(6, "0")}`;
}

type Lab = readonly [lightness: number, a: number, b: number];

/** OKLab. Equal distances in it look equally large, unlike in RGB. */
function labOf(hex: string): Lab {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** The hue is an angle in degrees. Where a screen cannot show a color this vivid, it gets paler until it can. */
function hexFrom(lightness: number, vividness: number, hue: number): string {
  const x = Math.cos((hue * Math.PI) / 180);
  const y = Math.sin((hue * Math.PI) / 180);
  for (let c = vividness; ; c = Math.max(0, c - 0.004)) {
    const l = (lightness + (0.3963377774 * x + 0.2158037573 * y) * c) ** 3;
    const m = (lightness - (0.1055613458 * x + 0.0638541728 * y) * c) ** 3;
    const s = (lightness - (0.0894841775 * x + 1.291485548 * y) * c) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (c > 0 && rgb.some((v) => v < 0 || v > 1)) continue;
    let hex = "#";
    for (const v of rgb) {
      const shown = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
      hex += Math.round(Math.max(0, Math.min(1, shown)) * 255).toString(16).padStart(2, "0");
    }
    return hex;
  }
}

/**
 * Nearly black flowers would vanish on the nearly black page. A color darker than `CLEAR` is
 * shown as if in more light: lighter, with the same hue and saturation. Grays need the most of it.
 */
const CLEAR = 0.55;
const DARKEST_GRAY = 0.5;
const DARKEST_COLOR = 0.42;
/** The darkest deep tone, about as dark as the darkest ones in the catalog. */
const DEEPEST = 0.36;

/** How much more vivid the deep tone is. Petals glow from inside, paper and ribbon only have shadows in their folds. */
const PETAL = 2.2;
const FABRIC = 1.2;

/**
 * The picked color for the edge of a petal and a deeper one for its base. They relate like the
 * pairs in the catalog: blues get much deeper, yellows less, and yellows turn toward orange,
 * because a dark yellow looks like mud.
 */
function tonesOf(color: CustomColor, glow: number): TonePair {
  const [picked, a, b] = labOf(hexOf(color));
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  let light = hexOf(color);
  let lightness = picked;
  let vividness = Math.hypot(a, b);
  if (picked < CLEAR) {
    const darkest = lerp(DARKEST_GRAY, DARKEST_COLOR, clamp01(vividness / 0.1));
    lightness = lerp(darkest, CLEAR, (picked / CLEAR) ** 3);
    vividness *= lightness / Math.max(0.2, picked);
    light = hexFrom(lightness, vividness, hue);
  }

  const warmth = Math.cos(((hue - 75) * Math.PI) / 180) * clamp01(vividness / 0.05);
  const turn = 26 * Math.exp(-(((hue - 90) / 26) ** 2));
  const deep = hexFrom(
    Math.max(DEEPEST, lightness * (0.62 + 0.1 * warmth)),
    Math.max(vividness, Math.min(0.17, glow * vividness)),
    hue - turn,
  );
  return [deep, light];
}

export const petalTones = (color: CustomColor) => tonesOf(color, PETAL);
export const fabricTones = (color: CustomColor) => tonesOf(color, FABRIC);

/**
 * For buttons and borders in the color of the ribbon. From a lightness of 0.66 on, any hue has
 * 4.5:1 against the page. Grays are lighter still, because a gray button looks switched off.
 */
export function accentOf(color: CustomColor): string {
  const light = fabricTones(color)[1];
  const [lightness, a, b] = labOf(light);
  const vividness = Math.hypot(a, b);
  const least = lerp(0.82, 0.66, clamp01(vividness / 0.1));
  return lightness >= least ? light : hexFrom(least, vividness, (Math.atan2(b, a) * 180) / Math.PI);
}

/** How far apart two colors are for somebody who names them. Hue counts more than lightness. */
export function difference(one: string, other: string): number {
  const a = labOf(one);
  const b = labOf(other);
  return Math.hypot((a[0] - b[0]) / 2, a[1] - b[1], a[2] - b[2]);
}
