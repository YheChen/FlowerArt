import { GLYPHS, GLYPH_COUNT, normalizeCoverage } from "./glyphs";
import { SUB_X, SUB_Y } from "./view";

/** The part of the 2D canvas API that is needed, so Node canvases work as well. */
export type Context2D = {
  font: string;
  fillStyle: unknown;
  textAlign: string;
  textBaseline: string;
  direction: string;
  measureText(text: string): { width: number; fontBoundingBoxAscent: number; fontBoundingBoxDescent: number };
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray | Uint8Array };
};
export type CanvasFactory = (width: number, height: number) => { getContext(type: "2d"): Context2D | null };

export type FontMetrics = {
  /** CSS font string whose characters are exactly one cell wide. */
  font: string;
  /** Distance from the top of a cell to the text baseline. */
  baseline: number;
};

export type Atlas = {
  cellW: number;
  cellH: number;
  metrics: FontMetrics;
  /** One byte of coverage per pixel. Glyph g starts at g * cellW * cellH. */
  alpha: Uint8Array;
  /** 8 normalised values per glyph, measured from `alpha`. */
  coverage: Float32Array;
};

/** Finds the font size at which one character fills the width of a cell. */
export function fitFont(ctx: Context2D, family: string, weight: number, cellW: number, cellH: number): FontMetrics {
  ctx.font = `${weight} 100px ${family}`;
  const probe = ctx.measureText("M");
  const size = (100 * cellW) / probe.width;
  const ascent = (probe.fontBoundingBoxAscent * size) / 100;
  const descent = (probe.fontBoundingBoxDescent * size) / 100;
  return { font: `${weight} ${size}px ${family}`, baseline: (cellH + ascent - descent) / 2 };
}

/** Mean coverage of each of the 2 by 4 parts of one glyph. */
function measure(alpha: Uint8Array, offset: number, cellW: number, cellH: number, out: Float32Array, at: number): void {
  const sums = new Float64Array(8);
  const counts = new Float64Array(8);
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const part = Math.floor((y * SUB_Y) / cellH) * SUB_X + Math.floor((x * SUB_X) / cellW);
      sums[part] += alpha[offset + y * cellW + x];
      counts[part]++;
    }
  }
  for (let i = 0; i < 8; i++) out[at + i] = sums[i] / counts[i] / 255;
}

/** Draws every glyph at device resolution and measures its shape from the same pixels. */
export function buildAtlas(createCanvas: CanvasFactory, family: string, weight: number, cellW: number): Atlas {
  const cellH = cellW * 2;
  // One glyph per slot with an empty slot between them, so nothing bleeds into a neighbor.
  const stride = cellW * 2;
  const width = GLYPH_COUNT * stride;
  const ctx = createCanvas(width, cellH).getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  const metrics = fitFont(ctx, family, weight, cellW, cellH);
  ctx.font = metrics.font;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  for (let g = 1; g < GLYPH_COUNT; g++) ctx.fillText(GLYPHS[g], g * stride + cellW / 2, metrics.baseline);
  const pixels = ctx.getImageData(0, 0, width, cellH).data;

  const size = cellW * cellH;
  const alpha = new Uint8Array(GLYPH_COUNT * size);
  const raw = new Float32Array(GLYPH_COUNT * 8);
  for (let g = 1; g < GLYPH_COUNT; g++) {
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        alpha[g * size + y * cellW + x] = pixels[(y * width + g * stride + x) * 4 + 3];
      }
    }
    measure(alpha, g * size, cellW, cellH, raw, g * 8);
  }
  return { cellW, cellH, metrics, alpha, coverage: normalizeCoverage(raw) };
}
