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

export type Fit = { width: number; height: number };

/** Largest scale at which a world box of the given size fits the grid. */
export function fitScale(cols: number, rows: number, box: Fit): number {
  return Math.min((cols * SUB_X) / box.width, (rows * SUB_Y) / box.height);
}
