import type { CanvasFactory } from "@/lib/engine/atlas";
import { createPen, type Kit, type Pen } from "@/lib/engine/still";

/** The font of the whole app, as it is declared in globals.css. */
export const FONT = "'Plex Mono'";

export const createCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as ReturnType<CanvasFactory>;
};

export const KIT: Kit = { createCanvas, glyphFont: FONT, letterFont: FONT };

const pens = new Map<number, Promise<Pen>>();

/** Glyphs with cells of this width in device pixels. They are drawn once and kept. */
export function getPen(cellW: number): Promise<Pen> {
  let pen = pens.get(cellW);
  if (!pen) {
    // Without the font the pictures use the fallback font, which still reads well.
    const loaded = document.fonts.load(`700 20px ${FONT}`).catch(() => []);
    pen = loaded.then(() => createPen(KIT, cellW));
    pens.set(cellW, pen);
  }
  return pen;
}

/** Safari has no idle callbacks. */
export function whenIdle(work: () => void): void {
  if (typeof requestIdleCallback === "function") requestIdleCallback(work, { timeout: 400 });
  else setTimeout(work, 16);
}
