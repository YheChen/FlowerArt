/** Runs in the browser during tests. Exposes the engine without shipping a test page. */
import type { Bouquet, Stem } from "@/lib/bouquet/types";
import { PAPER, RIBBON } from "@/lib/bouquet/ids";
import { buildAtlas, type Atlas, type CanvasFactory } from "@/lib/engine/atlas";
import { viewCard } from "@/lib/engine/card";
import { compositeCells } from "@/lib/engine/composite";
import { renderCells } from "@/lib/engine/cpu";
import { driftPetals, petalBuffer } from "@/lib/engine/drift";
import { GlRenderer } from "@/lib/engine/gl/renderer";
import { createMatcher } from "@/lib/engine/glyphs";
import { drawLetter } from "@/lib/engine/letter";
import { composeScene } from "@/lib/engine/scene";
import { Stage, type StageOptions } from "@/lib/engine/stage";
import { KEYFRAMES, Unwrap } from "@/lib/engine/unwrap";
import type { View } from "@/lib/engine/view";

const createCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as ReturnType<CanvasFactory>;
};

async function loadAtlas(cellW: number): Promise<Atlas> {
  await document.fonts.load("700 20px 'Plex Mono'");
  return buildAtlas(createCanvas, "'Plex Mono'", 700, cellW);
}

export type Comparison = {
  cells: number;
  filled: number;
  /** Cells where only one of the two renderers drew something. */
  outline: number;
  /** Filled cells with exactly the same glyph. */
  sameGlyph: number;
  /** Mean absolute color difference over cells both filled, 0 to 255. */
  colorError: number;
  /** Mean ink difference per cell, 0 to 1. Two different glyphs can still look the same. */
  inkError: number;
  /** Mean absolute color difference over all pixels, 0 to 255. Includes the letter. */
  pixelError: number;
  /** Share of the picture that is bright paper. */
  paper: number;
};

/** What else is in a compared picture. `open` should hit a keyframe, because only WebGL blends smoothly. */
export type Setting = { message?: string; open?: number; petals?: number };

let stage: Stage | null = null;
/** Every phase the parcel went through since the stage was mounted. */
let phases: string[] = [];

function arrange(stems: Stem[], message = ""): Bouquet {
  const names = message ? { to: "Mei", from: "Leo" } : { to: "", from: "" };
  return { v: 1, seed: 7, stems, greens: ["eucalyptus", "babysbreath"], paper: PAPER.kraft, ribbon: RIBBON.crimson, message, ...names };
}

const api = {
  /** Replaces the page with one full screen stage. Calling it again disposes the last one. */
  async mount(stems: Stem[], options: Partial<StageOptions> = {}, message = "", wrapped = false): Promise<void> {
    stage?.dispose();
    phases = [];
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;background:#0e0c10";
    document.body.replaceChildren(box);
    await new Promise<void>((resolve) => {
      const onPhase = (phase: string) => phases.push(phase);
      stage = new Stage(box, { font: "'Plex Mono'", ...options, onReady: resolve, onPhase });
      const bouquet = arrange(stems, message);
      stage.setScene(composeScene(bouquet));
      if (wrapped) stage.wrap(bouquet);
    });
  },
  get phases(): string[] {
    return phases;
  },
  get stage(): Stage {
    if (!stage) throw new Error("Nothing is mounted");
    return stage;
  },

  /**
   * Compares the text on the canvas with the text as the browser would draw it. Returns the share
   * of its pixels that are the same, so anything in front of a letter would lower it.
   */
  async letterMatch(): Promise<number> {
    const { stage } = api;
    const { text } = stage;
    if (!text) throw new Error("No text is showing");
    stage.request();
    const shot = document.createElement("canvas");
    shot.width = stage.canvas.width;
    shot.height = stage.canvas.height;
    const ctx = shot.getContext("2d")!;
    // The canvas can only be read in the frame in which it was drawn.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    ctx.drawImage(stage.canvas, 0, 0);
    const picture = ctx.getImageData(0, 0, shot.width, shot.height).data;
    const { bitmap, x, y } = text;
    let ink = 0;
    let same = 0;
    for (let row = 0; row < bitmap.height - bitmap.cellW * 2; row++) {
      for (let col = 0; col < bitmap.width; col++) {
        const from = (row * bitmap.width + col) * 4;
        if (bitmap.data[from + 3] < 250) continue;
        ink++;
        const to = ((y + row) * shot.width + x + col) * 4;
        let off = 0;
        for (let k = 0; k < 3; k++) off = Math.max(off, Math.abs(picture[to + k] - bitmap.data[from + k]));
        if (off <= 6) same++;
      }
    }
    if (ink < 500) throw new Error("The letter has no ink");
    return same / ink;
  },

  /** Draws the same view with both renderers, shows them side by side and compares the cells. */
  async compare(stems: Stem[], view: View, cols: number, rows: number, cellW: number, setting: Setting = {}): Promise<Comparison> {
    const { message = "", open = 1 } = setting;
    const atlas = await loadAtlas(cellW);
    const bouquet = arrange(stems, message);
    const scene = composeScene(bouquet);
    const { mesh } = scene;
    // The letter comes out near the end of the unwrap.
    const card = open === 1 ? scene.card : null;
    const bitmap = card && drawLetter(createCanvas, card.layout, "'Plex Mono'", 400, cellW);
    const sheet = card && viewCard(card, view, cols, rows, cellW, bitmap);
    const parcel = new Unwrap(bouquet, mesh.positions);
    while (parcel.prepare() >= 0);
    const petals = setting.petals === undefined ? null : driftPetals(parcel.petals, setting.petals, petalBuffer());

    const canvas = document.createElement("canvas");
    const renderer = GlRenderer.create(canvas);
    if (!renderer) throw new Error("No WebGL2");
    renderer.setGrid(cols, rows, atlas);
    renderer.setMesh(mesh, KEYFRAMES);
    parcel.frames.forEach((positions, slot) => renderer.setKeyframe(slot, positions));
    renderer.setCard(card && card.mesh);
    renderer.setLetter(bitmap);
    renderer.render({ view, card: sheet, open, petals });
    const shot = document.createElement("canvas");
    shot.width = canvas.width * 2;
    shot.height = canvas.height;
    const ctx = shot.getContext("2d")!;
    ctx.drawImage(canvas, 0, 0);
    const gpu = renderer.readCells();
    const error = renderer.gl.getError();
    if (error !== 0) throw new Error(`GL error ${error}`);
    renderer.dispose();

    const posed = { ...mesh, positions: parcel.frames[Math.round(open * (KEYFRAMES - 1))] };
    const cpu = renderCells(posed, view, cols, rows, createMatcher(atlas.coverage), { card: card?.mesh, petals });
    const image = compositeCells(cpu, atlas, sheet, bitmap);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    ctx.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), canvas.width, 0);
    shot.id = "shot";
    document.body.replaceChildren(shot);

    const ink = (glyph: number) => {
      let sum = 0;
      for (let i = 0; i < 8; i++) sum += atlas.coverage[glyph * 8 + i];
      return sum / 8;
    };
    const out: Comparison = {
      cells: cols * rows,
      filled: 0,
      outline: 0,
      sameGlyph: 0,
      colorError: 0,
      inkError: 0,
      pixelError: 0,
      paper: 0,
    };
    for (let i = 0; i < pixels.length; i += 4) {
      for (let k = 0; k < 3; k++) out.pixelError += Math.abs(pixels[i + k] - image.data[i + k]);
      if (pixels[i] > 220 && pixels[i + 1] > 205 && pixels[i + 2] > 180) out.paper++;
    }
    out.pixelError /= pixels.length * 0.75;
    out.paper /= pixels.length / 4;
    for (let i = 0; i < cols * rows; i++) {
      const a = gpu.glyph[i];
      const b = cpu.glyph[i];
      if (a === 0 && b === 0) continue;
      if (a === 0 || b === 0) {
        out.outline++;
        continue;
      }
      out.filled++;
      if (a === b) out.sameGlyph++;
      out.inkError += Math.abs(ink(a) - ink(b));
      for (let k = 0; k < 3; k++) out.colorError += Math.abs(gpu.color[i * 3 + k] - cpu.color[i * 3 + k]) / 3;
    }
    out.colorError /= out.filled;
    out.inkError /= out.filled;
    return out;
  },
};

export type Harness = typeof api;
(window as unknown as { harness: Harness }).harness = api;
