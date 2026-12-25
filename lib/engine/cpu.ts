import { PETAL_STRIDE } from "./drift";
import { cellHash, type GlyphMatcher } from "./glyphs";
import { LOOK, OCCLUSION_TAPS, SEAM_TAPS, rollOff } from "./look";
import type { Vec3 } from "./math";
import { CARD_ID, type MeshData } from "./mesh";
import { CAMERA_DISTANCE, SUB_X, SUB_Y, project, viewMatrix, type View } from "./view";

/**
 * The same four passes as the WebGL renderer, on the CPU. Used by the unit tests, for
 * "copy as text", for thumbnails and when WebGL2 is missing.
 */

export type GBuffer = {
  width: number;
  height: number;
  /** View space height toward the camera. Empty samples hold -Infinity. */
  depth: Float32Array;
  light: Float32Array;
  color: Float32Array;
  petal: Uint16Array;
  head: Uint16Array;
};

export type Cells = {
  cols: number;
  rows: number;
  /** Index into GLYPHS. 0 is an empty cell. */
  glyph: Uint8Array;
  /** r, g, b per cell. */
  color: Uint8Array;
  /** Brightness of the letter for every sample, 0 where the card does not show. */
  card: Float32Array | null;
};

function createGBuffer(width: number, height: number): GBuffer {
  const size = width * height;
  return {
    width,
    height,
    depth: new Float32Array(size).fill(-Infinity),
    light: new Float32Array(size),
    color: new Float32Array(size * 3),
    petal: new Uint16Array(size),
    head: new Uint16Array(size),
  };
}

/**
 * Pass 1: z-buffered triangles with color, lambert light, ids and depth. Pass the result of an
 * earlier call as `g` to draw a second mesh into the same picture, and `m` if it moves on its own.
 */
export function rasterize(
  mesh: MeshData,
  view: View,
  cols: number,
  rows: number,
  g = createGBuffer(cols * SUB_X, rows * SUB_Y),
  m = viewMatrix(view),
): GBuffer {
  const { width, height } = g;

  const focal = view.scale * CAMERA_DISTANCE;
  const count = mesh.vertexCount;
  const vx = new Float64Array(count);
  const vy = new Float64Array(count);
  const vz = new Float64Array(count);
  const sx = new Float64Array(count);
  const sy = new Float64Array(count);
  const p = mesh.positions;
  for (let i = 0; i < count; i++) {
    const x = p[i * 3];
    const y = p[i * 3 + 1];
    const z = p[i * 3 + 2];
    vx[i] = m[0] * x + m[1] * y + m[2] * z + m[3];
    vy[i] = m[4] * x + m[5] * y + m[6] * z + m[7];
    vz[i] = m[8] * x + m[9] * y + m[10] * z + m[11];
    const w = focal / (CAMERA_DISTANCE - vz[i]);
    sx[i] = width / 2 + vx[i] * w;
    sy[i] = height / 2 - vy[i] * w;
  }

  const idx = mesh.indices;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t];
    const b = idx[t + 1];
    const c = idx[t + 2];
    const area = (sx[b] - sx[a]) * (sy[c] - sy[a]) - (sx[c] - sx[a]) * (sy[b] - sy[a]);
    if (Math.abs(area) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(sx[a], sx[b], sx[c])));
    const x1 = Math.min(width - 1, Math.ceil(Math.max(sx[a], sx[b], sx[c])));
    const y0 = Math.max(0, Math.floor(Math.min(sy[a], sy[b], sy[c])));
    const y1 = Math.min(height - 1, Math.ceil(Math.max(sy[a], sy[b], sy[c])));
    if (x0 > x1 || y0 > y1) continue;

    // Petals are lit on both sides, so the normal is turned toward the camera.
    let nx = (vy[b] - vy[a]) * (vz[c] - vz[a]) - (vz[b] - vz[a]) * (vy[c] - vy[a]);
    let ny = (vz[b] - vz[a]) * (vx[c] - vx[a]) - (vx[b] - vx[a]) * (vz[c] - vz[a]);
    let nz = (vx[b] - vx[a]) * (vy[c] - vy[a]) - (vy[b] - vy[a]) * (vx[c] - vx[a]);
    const l = Math.hypot(nx, ny, nz) || 1;
    if (nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const facing = (nx * LOOK.light[0] + ny * LOOK.light[1] + nz * LOOK.light[2]) / l;
    const light = LOOK.ambient + LOOK.diffuse * Math.max(0, facing * LOOK.wrapScale + LOOK.wrapBias);

    const petalId = mesh.ids[a * 2];
    const headId = mesh.ids[a * 2 + 1];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const fx = x + 0.5;
        const fy = y + 0.5;
        const wb = ((fx - sx[a]) * (sy[c] - sy[a]) - (sx[c] - sx[a]) * (fy - sy[a])) / area;
        const wc = ((sx[b] - sx[a]) * (fy - sy[a]) - (fx - sx[a]) * (sy[b] - sy[a])) / area;
        const wa = 1 - wb - wc;
        if (wa < -0.001 || wb < -0.001 || wc < -0.001) continue;
        const z = wa * vz[a] + wb * vz[b] + wc * vz[c];
        const i = y * width + x;
        if (z <= g.depth[i]) continue;
        g.depth[i] = z;
        g.petal[i] = petalId;
        g.head[i] = headId;
        const cover = (wa * mesh.colors[a * 4 + 3] + wb * mesh.colors[b * 4 + 3] + wc * mesh.colors[c * 4 + 3]) / 255;
        g.light[i] = light * cover;
        for (let k = 0; k < 3; k++) {
          g.color[i * 3 + k] =
            (wa * mesh.colors[a * 4 + k] + wb * mesh.colors[b * 4 + k] + wc * mesh.colors[c * 4 + k]) / 255;
        }
      }
    }
  }
  return g;
}

/** Pass 2: seams between petals, occlusion and the tone curve. */
export function shade(g: GBuffer): Float32Array {
  const { width, height, depth, petal, head, light, color } = g;
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (petal[i] === 0) continue;
      let seam = false;
      for (const [dx, dy] of SEAM_TAPS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx;
        if (petal[j] !== petal[i] && depth[j] - depth[i] > LOOK.seamDepth) seam = true;
      }
      let occlusion = 0;
      for (const [dx, dy] of OCCLUSION_TAPS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx;
        const dz = depth[j] - depth[i];
        if (dz > LOOK.occlusionStart) {
          occlusion += Math.min(1, dz * LOOK.occlusionGain) * (head[j] !== head[i] ? LOOK.otherHead : LOOK.sameHead);
        }
      }
      let L = light[i] * Math.max(LOOK.occlusionFloor, 1 - LOOK.occlusionStrength * occlusion);
      if (petal[i] === CARD_ID) {
        out[i] = Math.min(1, LOOK.cardBase + LOOK.cardLight * L);
        continue;
      }
      if (seam) L *= LOOK.seamTone;
      const value = Math.max(color[i * 3], color[i * 3 + 1], color[i * 3 + 2]);
      out[i] = rollOff(LOOK.gain * Math.pow(L, LOOK.gamma) * (LOOK.toneBase + LOOK.toneColor * value));
    }
  }
  return out;
}

/** Pass 3: one glyph and one color per cell. */
export function toCells(g: GBuffer, tone: Float32Array, match: GlyphMatcher): Cells {
  const cols = g.width / SUB_X;
  const rows = g.height / SUB_Y;
  const cells: Cells = { cols, rows, glyph: new Uint8Array(cols * rows), color: new Uint8Array(cols * rows * 3), card: null };
  const v = new Float64Array(8);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      let red = 0;
      let green = 0;
      let blue = 0;
      let top = 0;
      let hits = 0;
      for (let j = 0; j < SUB_Y; j++) {
        for (let i = 0; i < SUB_X; i++) {
          const k = (r * SUB_Y + j) * g.width + c * SUB_X + i;
          const L = tone[k];
          if (g.petal[k] === CARD_ID) {
            // The letter is drawn as a sheet. Glyphs only show what stands in front of it.
            cells.card ??= new Float32Array(g.width * g.height);
            cells.card[k] = L;
            v[j * 2 + i] = 0;
            continue;
          }
          v[j * 2 + i] = L;
          if (g.petal[k] === 0) continue;
          sum += L;
          red += g.color[k * 3] * L;
          green += g.color[k * 3 + 1] * L;
          blue += g.color[k * 3 + 2] * L;
          top = Math.max(top, L);
          hits++;
        }
      }
      if (hits === 0) continue;
      // Contrast inside the cell picks the shape, overall brightness picks the density.
      const density = Math.pow(top, LOOK.densityPower);
      for (let i = 0; i < 8; i++) v[i] = Math.pow(v[i] / top, LOOK.shapePower) * density;
      const cell = r * cols + c;
      cells.glyph[cell] = match(v, cellHash(r, c));
      // The brightest channel stops at 255 and takes the others with it, so pale petals keep their tint.
      const brightest = Math.max(red, green, blue, 1e-4);
      const gain = 255 * Math.min((LOOK.colorBase + LOOK.colorTone * (sum / hits)) / sum, 1 / brightest);
      cells.color[cell * 3] = red * gain;
      cells.color[cell * 3 + 1] = green * gain;
      cells.color[cell * 3 + 2] = blue * gain;
    }
  }
  return cells;
}

/** Loose petals are not matched: each one is a single glyph in the cell where it is, if nothing hides it. */
function scatter(cells: Cells, g: GBuffer, view: View, petals: Float32Array): void {
  const m = viewMatrix(view);
  for (let i = 0; i < petals.length; i += PETAL_STRIDE) {
    const point: Vec3 = [petals[i], petals[i + 1], petals[i + 2]];
    const { x, y } = project(view, point, g.width, g.height);
    const col = Math.floor(x / SUB_X);
    const row = Math.floor(y / SUB_Y);
    if (col < 0 || row < 0 || col >= cells.cols || row >= cells.rows) continue;
    const z = m[8] * point[0] + m[9] * point[1] + m[10] * point[2] + m[11];
    if (g.depth[(row * SUB_Y + SUB_Y / 2) * g.width + col * SUB_X + SUB_X / 2] > z) continue;
    const cell = row * cells.cols + col;
    cells.glyph[cell] = petals[i + 3];
    for (let k = 0; k < 3; k++) cells.color[cell * 3 + k] = Math.round(petals[i + 4 + k] * 255);
  }
}

/** What can be in the picture besides the bouquet. */
export type Extras = {
  card?: MeshData | null;
  /** View matrix of the card, if it differs from the one of the bouquet. */
  cardMatrix?: Float64Array;
  /** Loose petals, as written by `driftPetals`. */
  petals?: Float32Array | null;
};

export function renderCells(
  mesh: MeshData,
  view: View,
  cols: number,
  rows: number,
  match: GlyphMatcher,
  { card, cardMatrix, petals }: Extras = {},
): Cells {
  const g = rasterize(mesh, view, cols, rows);
  if (card) rasterize(card, view, cols, rows, g, cardMatrix);
  const cells = toCells(g, shade(g), match);
  if (petals) scatter(cells, g, view, petals);
  return cells;
}
