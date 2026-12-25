import type { Atlas } from "./atlas";
import { CARD_PAPER, HOLE, mapPoint, type CardView } from "./card";
import type { Cells } from "./cpu";
import type { LetterBitmap } from "./letter";
import type { Rgb } from "./math";
import { SUB_X, SUB_Y } from "./view";

export const BACKGROUND: Rgb = [14, 12, 16];

/** Finds the pixel of the letter bitmap that belongs to a pixel of the picture, or -1. `b` is its row on the card. */
function letterPixel(card: CardView, bitmap: LetterBitmap, x: number, y: number, b: number): number {
  const { cellW, width } = bitmap;
  const cellH = cellW * 2;
  const below = bitmap.height - cellH;
  if (card.mode === "text") {
    const bx = x - card.x;
    const by = y - card.y;
    return bx < 0 || by < 0 || bx >= width || by >= below ? -1 : by * width + bx;
  }
  if (card.mode === "none") return -1;
  // From the side every row is a string of "~". The signs keep their size and follow the slant of the card.
  const rows = card.lines.length;
  const row = Math.floor((b + rows) / 2);
  if (row < 0 || row >= rows) return -1;
  const middle = row * 2 + 1 - rows;
  const slot = Math.floor((x - card.x) / cellW);
  const m = card.toPixels;
  const at = card.x + (slot + 0.5) * cellW;
  const a = (at * (m[7] * middle + m[8]) - (m[1] * middle + m[2])) / (m[0] - at * m[6]);
  const col = a + card.cols / 2;
  const line = card.lines[row];
  if (col < line.col || col >= line.col + line.width) return -1;
  const by = y - Math.floor(mapPoint(m, a, middle)[1] + 0.5) + cellW;
  return by < 0 || by >= cellH ? -1 : (below + by) * width + x - card.x - slot * cellW;
}

/** Pass 4 on the CPU: draws the cells, and the letter if it shows, into an RGBA image. */
export function compositeCells(
  cells: Cells,
  atlas: Atlas,
  card: CardView | null = null,
  bitmap: LetterBitmap | null = null,
): { width: number; height: number; data: Uint8ClampedArray } {
  const { cellW, cellH, alpha } = atlas;
  const width = cells.cols * cellW;
  const height = cells.rows * cellH;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const r = Math.floor(y / cellH);
    const inY = y - r * cellH;
    const sampleY = r * SUB_Y + Math.floor((inY * SUB_Y) / cellH);
    for (let x = 0; x < width; x++) {
      const c = Math.floor(x / cellW);
      const inX = x - c * cellW;
      const o = (y * width + x) * 4;
      data[o + 3] = 255;

      const sheet = cells.card ? cells.card[sampleY * cells.cols * SUB_X + c * SUB_X + Math.floor((inX * SUB_X) / cellW)] : 0;
      if (sheet > 0 && card) {
        const [a, b] = mapPoint(card.toCard, x + 0.5, y + 0.5);
        if (Math.abs(a) <= card.halfWidth && Math.abs(b) <= card.halfHeight) {
          const light = 255 * sheet;
          const under = b - card.halfHeight + HOLE.up;
          const hole = Math.hypot(a, under) < HOLE.radius;
          const thread = !hole && under > 0 && Math.abs(Math.abs(a) - HOLE.thread) < HOLE.width;
          const at = bitmap ? letterPixel(card, bitmap, x, y, b) * 4 : -1;
          const ink = bitmap && at >= 0 ? bitmap.data[at + 3] / 255 : 0;
          for (let k = 0; k < 3; k++) {
            const paper = hole ? BACKGROUND[k] : (thread ? card.thread : CARD_PAPER)[k] * light;
            data[o + k] = ink > 0 && bitmap ? paper + (bitmap.data[at + k] - paper) * ink : paper;
          }
          continue;
        }
      }
      const cell = r * cells.cols + c;
      const a = alpha[cells.glyph[cell] * cellW * cellH + inY * cellW + inX] / 255;
      for (let k = 0; k < 3; k++) data[o + k] = BACKGROUND[k] + (cells.color[cell * 3 + k] - BACKGROUND[k]) * a;
    }
  }
  return { width, height, data };
}
