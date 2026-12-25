import { getColor } from "@/lib/bouquet/catalog";
import type { ColorId, FlowerId } from "@/lib/bouquet/types";
import { buildAtlas, type Atlas, type CanvasFactory } from "./atlas";
import { viewCard } from "./card";
import { compositeCells } from "./composite";
import { renderCells, type Cells } from "./cpu";
import { GLYPHS, createMatcher, type GlyphMatcher } from "./glyphs";
import { drawLetter } from "./letter";
import { hexToRgb, normalize } from "./math";
import { Mesh, frame, type MeshData } from "./mesh";
import { createRng } from "./rng";
import { readingOf, viewScene, type Picture, type Pose, type Scene } from "./scene";
import { getSpecies } from "./species";
import { DEFAULT_PITCH, SUB_X, SUB_Y, type View } from "./view";

/** Still pictures, drawn on the CPU: thumbnails, downloads, plain text and the snapshot script. */

export type Image = { width: number; height: number; data: Uint8ClampedArray };

/** What drawing needs from its surroundings. Fonts are CSS families. */
export type Kit = { createCanvas: CanvasFactory; glyphFont: string; letterFont: string };

export type Pen = { atlas: Atlas; match: GlyphMatcher };

export function createPen(kit: Kit, cellW: number): Pen {
  const atlas = buildAtlas(kit.createCanvas, kit.glyphFont, 700, cellW);
  return { atlas, match: createMatcher(atlas.coverage) };
}

/** Exactly what the stage shows in a picture of this size. */
export function drawScene(kit: Kit, scene: Scene, picture: Picture, pose: Pose): Image {
  const { cols, rows, cellW } = picture;
  const { atlas, match } = createPen(kit, cellW);
  const reading = readingOf(scene, picture);
  const view = viewScene(scene, picture, reading, pose);
  const { card } = scene;
  const bitmap = card && reading && drawLetter(kit.createCanvas, card.layout, kit.letterFont, 400, reading.column);
  const sheet = card && viewCard(card, view, cols, rows, cellW, bitmap);
  const cells = renderCells(scene.mesh, view, cols, rows, match, { card: sheet && card.mesh });
  return compositeCells(cells, atlas, sheet, bitmap);
}

/** One flower on its own, and the view that fills a picture with it. */
export function portrait(flower: FlowerId, color: ColorId, cols: number, rows: number): { mesh: MeshData; view: View } {
  const species = getSpecies(flower);
  const [deep, light] = getColor(color).tones;
  const lean = species.lean ?? 1;
  const mesh = new Mesh();
  mesh.head = 1;
  const up = normalize([0.1, 1.35 - 0.85 * lean, 0.25 + 0.6 * lean]);
  species.build(mesh, frame(up, [0, 0, 0], 1), { deep: hexToRgb(deep), light: hexToRgb(light) }, createRng(3));
  const data = mesh.finish();

  let low = Infinity;
  let high = -Infinity;
  let left = Infinity;
  let right = -Infinity;
  for (let i = 0; i < data.positions.length; i += 3) {
    left = Math.min(left, data.positions[i]);
    right = Math.max(right, data.positions[i]);
    low = Math.min(low, data.positions[i + 1]);
    high = Math.max(high, data.positions[i + 1]);
  }
  const width = right - left;
  // Slender flowers would be a thin line in a square, so the lower part of their stem is cut off.
  const height = Math.min(high - low, Math.max(width * 1.35, (high - low) * 0.62));
  const scale = Math.min((cols * SUB_X) / width, (rows * SUB_Y) / height) * 0.94;
  return { mesh: data, view: { yaw: 0.25, pitch: 0.1, roll: 0, scale, centerY: high - height / 2 } };
}

export function drawPortrait(pen: Pen, flower: FlowerId, color: ColorId, cols: number, rows: number): Image {
  const { mesh, view } = portrait(flower, color, cols, rows);
  return compositeCells(renderCells(mesh, view, cols, rows, pen.match), pen.atlas);
}

/** The cells as lines of plain characters, without the empty margin around the picture. */
export function cellsToText({ cols, rows, glyph }: Cells): string {
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let c = 0; c < cols; c++) line += GLYPHS[glyph[r * cols + c]];
    lines.push(line.trimEnd());
  }
  while (lines.length > 0 && lines[0] === "") lines.shift();
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  let margin = Infinity;
  for (const line of lines) if (line !== "") margin = Math.min(margin, line.length - line.trimStart().length);
  return lines.map((line) => line.slice(margin)).join("\n");
}

/** The front of the bouquet as plain text, `cols` characters wide. */
export function sceneToText(scene: Scene, match: GlyphMatcher, cols: number): string {
  // The picture is a little taller than any bouquet, so the width decides the size.
  const rows = Math.ceil((cols / 2) * Math.max(1, (scene.fit.height / scene.fit.width) * 1.06));
  const picture: Picture = { cols, rows, cellW: SUB_X, dpr: 1, top: 0, bottom: 0 };
  const view = viewScene(scene, picture, null, { yaw: 0, pitch: DEFAULT_PITCH });
  return cellsToText(renderCells(scene.mesh, view, cols, rows, match));
}
