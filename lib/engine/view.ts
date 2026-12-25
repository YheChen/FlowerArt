import type { Vec3 } from "./math";

/** Every cell is sampled on a grid of 2 by 4. Cells are twice as tall as wide, so samples are square. */
export const SUB_X = 2;
export const SUB_Y = 4;

/** Distance from the camera to the middle of the bouquet, in world units. */
export const CAMERA_DISTANCE = 9;
export const NEAR = 4;
export const FAR = 16;

export type View = {
  /** Turn around the vertical axis. 0 is the front, PI is the back with the letter. */
  yaw: number;
  pitch: number;
  /** Side to side sway around the point where the stems are tied. */
  roll: number;
  /** Subsamples per world unit at the middle of the bouquet. */
  scale: number;
  /** World height shown in the middle of the picture. */
  centerY: number;
};

export const DEFAULT_PITCH = 0.22;

/** The stems are tied here. The bouquet sways around this height. */
export const PIVOT_Y = -1.55;

export type Rotation = { m: Float64Array; ty: number };

/** Combined sway, yaw and pitch as one 3x4 matrix, shared by both renderers. */
export function viewMatrix(view: View): Float64Array {
  const cy = Math.cos(view.yaw);
  const sy = Math.sin(view.yaw);
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  const cr = Math.cos(view.roll);
  const sr = Math.sin(view.roll);
  // Yaw first, then the sway in screen space around the pivot, then the pitch.
  const rows = [
    [cy, 0, sy],
    [0, 1, 0],
    [-sy, 0, cy],
  ];
  const swayX = [cr, -sr, 0];
  const swayY = [sr, cr, 0];
  const a: number[][] = [];
  for (const s of [swayX, swayY, [0, 0, 1]]) {
    a.push([0, 1, 2].map((c) => s[0] * rows[0][c] + s[1] * rows[1][c] + s[2] * rows[2][c]));
  }
  const px = sr * PIVOT_Y;
  const py = PIVOT_Y - cr * PIVOT_Y - view.centerY;
  const m = new Float64Array(12);
  for (let c = 0; c < 3; c++) {
    m[c] = a[0][c];
    m[4 + c] = a[1][c] * cp - a[2][c] * sp;
    m[8 + c] = a[1][c] * sp + a[2][c] * cp;
  }
  m[3] = px;
  m[7] = py * cp;
  m[11] = py * sp;
  return m;
}

export type Projected = {
  /** Position in samples from the top left corner. */
  x: number;
  y: number;
  /** Samples per world unit at that depth. */
  perUnit: number;
};

/** Where a world point lands in a picture of the given size in samples. */
export function project(view: View, p: Vec3, width: number, height: number): Projected {
  const m = viewMatrix(view);
  const x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3];
  const y = m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7];
  const z = m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11];
  const perUnit = (view.scale * CAMERA_DISTANCE) / (CAMERA_DISTANCE - z);
  return { x: width / 2 + x * perUnit, y: height / 2 - y * perUnit, perUnit };
}

/** The part of the world that has to fit in the picture. */
export type Fit = { width: number; height: number; centerY: number };

/**
 * Finds the box that holds some meshes from every side at the usual pitch. Points are treated
 * as circles around the axis, because the bouquet turns.
 */
export function fitMesh(...meshes: Float32Array[]): Fit {
  const pitch = DEFAULT_PITCH;
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);
  let side = 0;
  let top = -Infinity;
  let bottom = Infinity;
  for (const positions of meshes) {
    for (let i = 0; i < positions.length; i += 3) {
      const r = Math.hypot(positions[i], positions[i + 2]);
      const y = positions[i + 1];
      side = Math.max(side, r);
      top = Math.max(top, y * cos + r * sin);
      bottom = Math.min(bottom, y * cos - r * sin);
    }
  }
  return { width: side * 2, height: top - bottom, centerY: (top + bottom) / 2 / cos };
}

/** Largest scale at which a world box of the given size fits the grid. */
export function fitScale(cols: number, rows: number, box: Pick<Fit, "width" | "height">): number {
  return Math.min((cols * SUB_X) / box.width, (rows * SUB_Y) / box.height);
}
