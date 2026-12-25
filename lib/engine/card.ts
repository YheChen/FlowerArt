import { BIND, shapeFor } from "./layout";
import { BITMAP_PAD, LETTER_COLUMNS, type LetterBitmap, type LetterLayout, type LetterLine } from "./letter";
import { clamp01, lerp, mix, smoothstep, type Rgb, type Vec3 } from "./math";
import { CARD_ID, HEAD_CARD, HEAD_NONE, Mesh, type MeshData } from "./mesh";
import { tube } from "./petal";
import { CAMERA_DISTANCE, DEFAULT_PITCH, SUB_X, SUB_Y, project, viewMatrix, type View } from "./view";
import type { Tones } from "./wrapper";

/** World width of one column of text. */
const UNIT = 0.036;
/** Empty columns between the text and the edge of the card. */
const PADDING = 3;
/** Petal ids of the string. The bouquet uses the low ones. */
const STRING_IDS = 65500;
/** Text narrower than this is hard to read, in CSS pixels per column. */
const LEAST_COLUMN = 8.4;
/**
 * The mesh is this much larger than the card, in columns. The last pass cuts it to the exact
 * edge, which would otherwise show the coarse steps of the samples.
 */
const BLEED = 0.5;

/** Distance between the two sides of the card. */
const THICKNESS = 0.006;

/** Above this the text shows, above the second value only lines do, below it nothing. */
const FACING_TEXT = 0.8;
const FACING_LINES = 0.35;

export const CARD_PAPER: Rgb = [0.965, 0.91, 0.816];
/** The punched hole: distance from the lower edge and radius. The string is two threads. In columns. */
export const HOLE = { up: 1.35, radius: 0.55, thread: 0.3, width: 0.13 } as const;

/** The letter as an object in the scene, with everything needed to draw its text. */
export type Card = {
  mesh: MeshData;
  layout: LetterLayout;
  /** Middle of the card. The text is centered on it. */
  center: Vec3;
  /** World width of one column. Rows are twice as tall. */
  unit: number;
  thread: Rgb;
};

export function cardColumns(layout: LetterLayout): number {
  return layout.cols + PADDING * 2;
}

/** Height of the card, measured in column widths. */
export function cardHeight(layout: LetterLayout): number {
  return layout.rows * 2 + PADDING * 2;
}

/**
 * Hangs the card behind the bouquet, looking at yaw PI. It is as large as its text needs, and
 * just far enough out that no flower covers it. `around` holds the points of the open bouquet.
 */
export function buildCard(layout: LetterLayout, stems: number, around: Float32Array, ribbon: Tones): Card {
  // Behind a slim bouquet a wide card has to be smaller, or it would show from the front.
  const widest = (LETTER_COLUMNS + PADDING * 2) * shapeFor(stems).width;
  const unit = UNIT * Math.min(1, widest / cardColumns(layout));
  const half = (cardColumns(layout) * unit) / 2;
  const height = cardHeight(layout) * unit;
  // Small cards end just above the ribbon, tall ones grow in both directions.
  const bottom = BIND[1] + 0.36 - Math.max(0, height - 1) / 2;
  const top = bottom + height;

  let reach = 0.4;
  for (let i = 0; i < around.length; i += 3) {
    if (Math.abs(around[i]) > half + 0.05 || around[i + 1] < bottom - 0.05 || around[i + 1] > top + 0.1) continue;
    reach = Math.max(reach, -around[i + 2]);
  }
  const z = -reach - 0.03;

  const mesh = new Mesh({ idsAfter: STRING_IDS });
  const bleed = BLEED * unit;
  mesh.head = HEAD_CARD;
  mesh.grid(1, 1, (u, v) => [v * (half + bleed), lerp(bottom - bleed, top + bleed, u), z], () => CARD_PAPER, CARD_ID);
  // The side without text is an ordinary surface, drawn with glyphs like everything else.
  mesh.cover = () => 0.62;
  mesh.grid(1, 1, (u, v) => [v * half, lerp(bottom, top, u), z + THICKNESS], () => CARD_PAPER);
  mesh.cover = () => 1;
  mesh.head = HEAD_NONE;
  for (const side of [1, -1]) {
    const x = side * HOLE.thread * unit;
    tube(
      mesh,
      [
        [x, bottom, z - 0.012],
        [x, bottom - 0.04, z - 0.005],
        [x * 1.5, lerp(bottom, BIND[1], 0.75), lerp(z, -0.22, 0.45)],
        [x, BIND[1] + 0.02, -0.21],
      ],
      0.009,
      (u) => mix(ribbon.light, ribbon.deep, u * 0.4),
      4,
    );
  }
  return { mesh: mesh.finish(), layout, center: [0, (bottom + top) / 2, z], unit, thread: mix(ribbon.deep, ribbon.light, 0.7) };
}

/** The string is tied to the back of the ribbon here. The letter grows out of this point. */
const ROOT: Vec3 = [0, BIND[1], -0.21];

/** View matrix for the card when `out` of it has come out from behind the ribbon, 0 to 1. */
function cardMatrix(view: View, out: number): Float64Array {
  const m = viewMatrix(view);
  if (out >= 1) return m;
  for (let row = 0; row < 12; row += 4) {
    const root = m[row] * ROOT[0] + m[row + 1] * ROOT[1] + m[row + 2] * ROOT[2];
    m[row + 3] += (1 - out) * root;
    for (let c = 0; c < 3; c++) m[row + c] *= out;
  }
  return m;
}

/** Row-major 3x3 matrix for points in a plane. */
export type Plane = Float32Array;

export function mapPoint(m: Plane, x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

/**
 * Turns card coordinates into device pixels. Card coordinates count columns from the middle
 * of the card, to the right and down as the reader sees them.
 */
function cardToPixels(card: Card, m: Float64Array, scale: number, cols: number, rows: number, cellW: number): Plane {
  const [cx, cy, cz] = card.center;
  const axis = (row: number): [number, number, number] => [
    -card.unit * m[row * 4],
    -card.unit * m[row * 4 + 1],
    m[row * 4] * cx + m[row * 4 + 1] * cy + m[row * 4 + 2] * cz + m[row * 4 + 3],
  ];
  const x = axis(0);
  const y = axis(1);
  const z = axis(2);
  const focal = (scale * CAMERA_DISTANCE * cellW) / SUB_X;
  const halfW = (cols * cellW) / 2;
  const halfH = rows * cellW;
  const out = new Float32Array(9);
  for (let k = 0; k < 3; k++) {
    const depth = (k === 2 ? CAMERA_DISTANCE : 0) - z[k];
    out[k] = halfW * depth + focal * x[k];
    out[3 + k] = halfH * depth - focal * y[k];
    out[6 + k] = depth;
  }
  return out;
}

function invert(m: Plane): Plane {
  const [a, b, c, d, e, f, g, h, i] = m;
  const out = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
  const size = Math.max(...out.map(Math.abs)) || 1;
  return new Float32Array(out.map((n) => n / size));
}

/** What the last pass needs to draw the card in one frame. */
export type CardView = {
  /** Row-major 3x4 view matrix for the mesh of the card. */
  matrix: Float64Array;
  mode: "none" | "lines" | "text";
  thread: Rgb;
  /** Half the size of the card, in columns. */
  halfWidth: number;
  halfHeight: number;
  toPixels: Plane;
  toCard: Plane;
  /** Text: the pixel for the top left corner of the bitmap. Lines: `x` is where the rows start. */
  x: number;
  y: number;
  lines: LetterLine[];
  cols: number;
};

/** How directly the written side looks at the viewer, from -1 to 1. */
export function facingOf(yaw: number): number {
  return -Math.cos(yaw);
}

/**
 * Prepares the card for one frame. Only the middle of the card decides where the text goes.
 * The characters stay on whole pixels and are never turned or squeezed, so they are readable
 * at every size. Until all of them fit on the turned card, rows of "~" stand in for them.
 * `out` is how far the card has come out during the unwrap.
 */
export function viewCard(
  card: Card,
  view: View,
  cols: number,
  rows: number,
  cellW: number,
  bitmap: LetterBitmap | null,
  out = 1,
): CardView {
  const { layout } = card;
  const facing = facingOf(view.yaw);
  const matrix = cardMatrix(view, out);
  const toPixels = cardToPixels(card, matrix, view.scale, cols, rows, cellW);
  const halfWidth = cardColumns(layout) / 2;
  const [x, y] = mapPoint(toPixels, 0, 0);
  const shown: CardView = {
    matrix,
    mode: "none",
    thread: card.thread,
    halfWidth,
    halfHeight: cardHeight(layout) / 2,
    toPixels,
    toCard: invert(toPixels),
    x: 0,
    y: 0,
    lines: layout.lines,
    cols: layout.cols,
  };
  if (!bitmap || facing <= FACING_LINES || out < 1) return shown;

  const textHalf = (layout.cols * bitmap.cellW) / 2;
  const left = x - mapPoint(toPixels, 0.5 - halfWidth, 0)[0];
  const right = mapPoint(toPixels, halfWidth - 0.5, 0)[0] - x;
  if (facing > FACING_TEXT && left >= textHalf && right >= textHalf) {
    shown.mode = "text";
    shown.x = Math.round(x - bitmap.width / 2);
    shown.y = Math.round(y - (layout.rows + BITMAP_PAD * 2) * bitmap.cellW);
  } else {
    shown.mode = "lines";
    shown.x = Math.round(mapPoint(toPixels, -layout.cols / 2, 0)[0]);
  }
  return shown;
}

export type Reading = {
  /** Width of one column of text in device pixels. */
  column: number;
  /** How much larger the picture gets when the card faces the viewer. */
  zoom: number;
};

/** Finds the text size for a picture. Where the card would be too small to read, the camera moves closer. */
export function readingFor(card: Card, base: View, cols: number, rows: number, cellW: number, dpr: number, height: number): Reading {
  const back: View = { ...base, yaw: Math.PI, pitch: DEFAULT_PITCH, roll: 0 };
  const spot = project(back, card.center, cols * SUB_X, rows * SUB_Y);
  const natural = (card.unit * spot.perUnit * cellW) / SUB_X;
  const wanted = Math.ceil(Math.max(natural, LEAST_COLUMN * dpr) - 0.3);
  const widest = Math.floor((cols * cellW * 0.97) / cardColumns(card.layout));
  const tallest = Math.floor((height * 0.94) / cardHeight(card.layout));
  const column = Math.max(3, Math.min(wanted, widest, tallest));
  return { column, zoom: column / natural };
}

/** 0 while the card looks away, 1 as soon as its text can show. */
export function nearness(yaw: number): number {
  return smoothstep(clamp01(facingOf(yaw) / FACING_TEXT));
}
