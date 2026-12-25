import type { Atlas } from "./atlas";
import type { Cells } from "./cpu";
import type { Rgb } from "./math";

export const BACKGROUND: Rgb = [14, 12, 16];

/** Pass 4 on the CPU: draws the cells into an RGBA image. */
export function compositeCells(cells: Cells, atlas: Atlas): { width: number; height: number; data: Uint8ClampedArray } {
  const { cellW, cellH, alpha } = atlas;
  const width = cells.cols * cellW;
  const height = cells.rows * cellH;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let r = 0; r < cells.rows; r++) {
    for (let c = 0; c < cells.cols; c++) {
      const cell = r * cells.cols + c;
      const glyph = cells.glyph[cell] * cellW * cellH;
      for (let y = 0; y < cellH; y++) {
        for (let x = 0; x < cellW; x++) {
          const a = alpha[glyph + y * cellW + x] / 255;
          const o = ((r * cellH + y) * width + c * cellW + x) * 4;
          for (let k = 0; k < 3; k++) data[o + k] = BACKGROUND[k] + (cells.color[cell * 3 + k] - BACKGROUND[k]) * a;
          data[o + 3] = 255;
        }
      }
    }
  }
  return { width, height, data };
}
