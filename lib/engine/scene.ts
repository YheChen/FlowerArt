import { getRibbon } from "@/lib/bouquet/catalog";
import type { Bouquet } from "@/lib/bouquet/types";
import { buildBouquet, palette } from "./bouquet";
import { buildCard, cardHeight, nearness, readingFor, type Card, type Reading } from "./card";
import type { Grid } from "./grid";
import { layoutLetter } from "./letter";
import { lerp } from "./math";
import type { MeshData } from "./mesh";
import { SUB_X, SUB_Y, fitMesh, fitScale, project, type Fit, type View } from "./view";

/** The bouquet, its letter if there is one, and the box that has to fit in the picture. */
export type Scene = { mesh: MeshData; card: Card | null; fit: Fit };

/** The grid of cells, plus the strips at the top and bottom that something else covers, in device pixels. */
export type Picture = Grid & { dpr: number; top: number; bottom: number };

/** Air around the bouquet. */
const MARGIN = 0.94;
/** Smallest gap between the letter and the edge of the picture, in CSS pixels. */
const GAP = 12;

/** Hangs a letter on a bouquet that is already built. Quick enough to run on every key press. */
export function withLetter(mesh: MeshData, bouquet: Bouquet): Scene {
  const layout = layoutLetter(bouquet);
  const tones = palette(getRibbon(bouquet.ribbon).tones);
  const card = layout && buildCard(layout, bouquet.stems.length, mesh.positions, tones);
  return { mesh, card, fit: card ? fitMesh(mesh.positions, card.mesh.positions) : fitMesh(mesh.positions) };
}

export function composeScene(bouquet: Bouquet): Scene {
  return withLetter(buildBouquet(bouquet), bouquet);
}

/** Height that is left for the scene, in device pixels. */
function roomOf(picture: Picture): number {
  const height = picture.rows * picture.cellW * 2;
  return Math.max(height / 4, height - picture.top - picture.bottom);
}

export type Pose = {
  yaw: number;
  pitch: number;
  roll?: number;
  /** The box to show while the parcel opens. Normally it is the one of the scene. */
  fit?: Fit;
  /** How far the letter has come out, 0 to 1. */
  letter?: number;
};

/** Shows the whole bouquet, in the middle of what is left between the strips. */
function wholeView(scene: Scene, picture: Picture, { yaw, pitch, roll = 0, fit = scene.fit }: Pose): View {
  const scale = fitScale(picture.cols, roomOf(picture) / (picture.cellW * 2), fit) * MARGIN;
  const down = (picture.top - picture.bottom) / 2 / (picture.cellW / SUB_X);
  return { yaw, pitch, roll, scale, centerY: fit.centerY + down / scale };
}

/** Text size and zoom for the letter in this picture. */
export function readingOf(scene: Scene, picture: Picture): Reading | null {
  if (!scene.card) return null;
  const { cols, rows, cellW, dpr } = picture;
  return readingFor(scene.card, wholeView(scene, picture, { yaw: 0, pitch: 0 }), cols, rows, cellW, dpr, roomOf(picture));
}

/** The view for a pose of the bouquet. It moves closer while the letter turns to the viewer. */
export function viewScene(scene: Scene, picture: Picture, reading: Reading | null, pose: Pose): View {
  const view = wholeView(scene, picture, pose);
  const near = nearness(pose.yaw) * (pose.letter ?? 1);
  if (!reading || !scene.card || near === 0) return view;

  // The picture grows around its middle. If that pushes the card over an edge, it is moved back.
  const close: View = { ...view, scale: view.scale * reading.zoom };
  const spot = project(close, scene.card.center, picture.cols * SUB_X, picture.rows * SUB_Y);
  const pixel = picture.cellW / SUB_X;
  const half = (cardHeight(scene.card.layout) * reading.column) / 2;
  const gap = Math.max(0, Math.min(GAP * picture.dpr, roomOf(picture) / 2 - half));
  const highest = picture.top + half + gap;
  const lowest = picture.rows * picture.cellW * 2 - picture.bottom - half - gap;
  const y = spot.y * pixel;
  const wanted = Math.max(highest, Math.min(lowest, y));
  const shift = (wanted - y) / (spot.perUnit * pixel * Math.cos(pose.pitch));
  return { ...view, scale: lerp(view.scale, close.scale, near), centerY: view.centerY + shift * near };
}
