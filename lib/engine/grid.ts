import { clamp01 } from "./math";

export type Grid = {
  cols: number;
  rows: number;
  /** Width of a cell in device pixels. Cells are twice as tall. */
  cellW: number;
};

export const MIN_COLS = 64;
/** The smallest cell, in device pixels. */
const SMALLEST = 3;
/** The most steps toward finer characters. */
export const FINEST = 3;
const PHONE_WIDTH = 640;
const PHONE_COLS = 88;
const PHONE_MOST = 90;
const DESKTOP_ROWS = 100;

/**
 * The width of a cell after some steps toward finer characters, or toward coarser ones below 0.
 * Every step has 1.4 times as many columns as the one before. Where the pixels of a screen are too
 * large for that, the steps get shorter, so that all of them still change the picture. Only cells
 * that start with less than 6 pixels do not have enough whole pixels left for three different steps.
 */
export function resizeCell(cell: number, steps: number): number {
  const ratio = steps > 0 ? Math.min(Math.SQRT2, (cell / SMALLEST) ** (1 / FINEST)) : Math.SQRT2;
  return cell / ratio ** steps;
}

/**
 * Picks the cell size from the size of the canvas, in CSS pixels. Phones get 72 to 90 columns.
 * Larger screens get about 100 rows, but never glyphs too small to read. `steps` is what the
 * viewer wants, see `resizeCell`. `quality` below 1 makes cells larger for slow devices.
 */
export function chooseGrid(width: number, height: number, dpr: number, steps = 0, quality = 1): Grid {
  const deviceW = Math.max(1, Math.round(width * dpr));
  const deviceH = Math.max(1, Math.round(height * dpr));
  let cell: number;
  if (width < PHONE_WIDTH) {
    cell = Math.max(Math.round((width * dpr) / PHONE_COLS), Math.ceil(deviceW / PHONE_MOST));
  } else {
    const sharp = dpr >= 1.5;
    const least = height < 560 ? 4 : sharp ? 5 : 6;
    cell = Math.max(least, height / DESKTOP_ROWS / 2) * dpr;
  }
  const wanted = resizeCell(cell, steps);
  // Slow devices step down, but the picture keeps at least this many columns.
  const widest = Math.max(wanted, Math.floor(deviceW / MIN_COLS));
  const cellW = Math.max(SMALLEST, Math.round(Math.min(wanted / quality, widest)));
  return {
    cols: Math.max(1, Math.floor(deviceW / cellW)),
    rows: Math.max(1, Math.floor(deviceH / (cellW * 2))),
    cellW,
  };
}

const SLOW_MS = 24;
const WINDOW = 30;
const STEP = 0.85;

/**
 * Watches frame times during motion. When 30 frames average more than 24 ms it asks for 15
 * percent fewer columns. If that does not help, the device is capped (for example by a low
 * power mode), so the step is taken back and the governor stops.
 */
export class FrameGovernor {
  quality = 1;
  private sum = 0;
  private count = 0;
  private before = 0;
  private locked = false;

  /** Returns true when `quality` changed. */
  sample(ms: number): boolean {
    // A long gap is a paused tab or a slow page, not a slow renderer.
    if (this.locked || ms > 250) return false;
    this.sum += ms;
    this.count++;
    if (this.count < WINDOW) return false;
    const mean = this.sum / this.count;
    this.sum = 0;
    this.count = 0;
    if (this.before > 0 && mean > this.before * 0.92) {
      this.quality = clamp01(this.quality / STEP);
      this.locked = true;
      return true;
    }
    if (mean <= SLOW_MS) {
      this.before = 0;
      return false;
    }
    if (this.quality <= 0.4) {
      this.locked = true;
      return false;
    }
    this.before = mean;
    this.quality *= STEP;
    return true;
  }

  /** Forgets a half filled window, for example after the picture stopped moving. */
  pause(): void {
    this.sum = 0;
    this.count = 0;
  }
}
