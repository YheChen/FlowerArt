import { describe, expect, test } from "vitest";
import { COLORS, PAPERS, RIBBONS, getColor, getPaper, getRibbon, isColorId, isPaperId, isRibbonId } from "@/lib/bouquet/catalog";
import { customColor, hexOf, isCustom } from "@/lib/bouquet/color";
import { hexToRgb } from "@/lib/engine/math";

/** As in WCAG. */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const PAGE = luminance("#0e0c10");
const contrast = (hex: string) => (luminance(hex) + 0.05) / (PAGE + 0.05);

/** 1000 colors, evenly spread over everything a color picker can return. */
const EVERYTHING: string[] = [];
const STEPS = ["00", "1c", "39", "55", "71", "8e", "aa", "c6", "e3", "ff"];
for (const r of STEPS) for (const g of STEPS) for (const b of STEPS) EVERYTHING.push(`#${r}${g}${b}`);

describe("picked colors", () => {
  test("stand wherever a color from a list can, and are never mistaken for one", () => {
    for (const hex of ["#000000", "#1fb5a8", "#ffffff"]) {
      const color = customColor(hex);
      expect(hexOf(color)).toBe(hex);
      expect([isCustom(color), isColorId(color), isPaperId(color), isRibbonId(color)]).toEqual([true, true, true, true]);
    }
    for (const { id } of [...COLORS, ...PAPERS, ...RIBBONS]) expect(isCustom(id)).toBe(false);
    for (const id of [0, 99, 0xffffff, 0x1000000 + 0.5, 0x2000000, -0x1000000, NaN, Infinity]) {
      expect([isColorId(id), isPaperId(id), isRibbonId(id)], String(id)).toEqual([false, false, false]);
    }
  });

  test("look as picked, unless they would vanish on the dark page", () => {
    for (const hex of ["#ffffff", "#1fb5a8", "#39ff14", "#ff0000", "#e6e6fa", "#c71585"]) {
      for (const { tones } of [getColor(customColor(hex)), getPaper(customColor(hex)), getRibbon(customColor(hex))]) {
        expect(tones[1]).toBe(hex);
      }
    }
    for (const hex of ["#000000", "#000080", "#3b0764", "#0b3d1e"]) {
      const [, light] = getColor(customColor(hex)).tones;
      expect(contrast(light), hex).toBeGreaterThan(contrast(hex) * 1.3);
    }
  });

  test("always have a darker tone for the shadows", () => {
    for (const hex of EVERYTHING) {
      const [deep, light] = getColor(customColor(hex)).tones;
      const [shade, fold] = getPaper(customColor(hex)).tones;
      expect(luminance(deep), hex).toBeLessThan(luminance(light));
      expect(luminance(shade), hex).toBeLessThan(luminance(fold));
      expect(contrast(light), hex).toBeGreaterThan(2);
    }
  });

  test("have the names that people would use", () => {
    const names: Record<string, string> = {
      "#000000": "black",
      "#ffffff": "white",
      "#808080": "gray",
      "#696969": "gray",
      "#ff0000": "red",
      "#800000": "burgundy",
      "#ffa500": "orange",
      "#8b4513": "brown",
      "#ffff00": "yellow",
      "#00ff00": "lime",
      "#008000": "green",
      "#008080": "teal",
      "#1fa7a0": "teal",
      "#40e0d0": "turquoise",
      "#0000ff": "blue",
      "#4682b4": "blue",
      "#add8e6": "pale blue",
      "#000080": "navy",
      "#800080": "purple",
      "#ff00ff": "magenta",
      "#ff1493": "hot pink",
      "#ffb6c1": "pink",
      "#bc8f8f": "dusty pink",
    };
    for (const [hex, name] of Object.entries(names)) expect(getColor(customColor(hex)).name, hex).toBe(name);
  });
});

test("buttons in the color of any ribbon can be read", () => {
  for (const { name, accent } of RIBBONS) expect(contrast(accent), name).toBeGreaterThan(4.5);
  for (const hex of EVERYTHING) expect(contrast(getRibbon(customColor(hex)).accent), hex).toBeGreaterThan(4.5);
  // A ribbon that is light enough lends them its own color. A gray button would look switched off.
  expect(getRibbon(customColor("#ffd400")).accent).toBe("#ffd400");
  expect(contrast(getRibbon(customColor("#000000")).accent)).toBeGreaterThan(9);
});
