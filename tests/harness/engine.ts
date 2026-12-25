/** Runs in the browser during tests. Exposes the engine without shipping a test page. */
import type { Stem } from "@/lib/bouquet/types";
import { PAPER, RIBBON } from "@/lib/bouquet/ids";
import { buildAtlas, type Atlas, type CanvasFactory } from "@/lib/engine/atlas";
import { buildBouquet, type Arrangement } from "@/lib/engine/bouquet";
import { compositeCells } from "@/lib/engine/composite";
import { renderCells } from "@/lib/engine/cpu";
import { GlRenderer } from "@/lib/engine/gl/renderer";
import { createMatcher } from "@/lib/engine/glyphs";
import { Stage, type StageOptions } from "@/lib/engine/stage";
import { fitMesh, type View } from "@/lib/engine/view";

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
};

let stage: Stage | null = null;

function arrange(stems: Stem[]): Arrangement {
  return { seed: 7, stems, greens: ["eucalyptus", "babysbreath"], paper: PAPER.kraft, ribbon: RIBBON.crimson };
}

const api = {
  /** Replaces the page with one full screen stage. Calling it again disposes the last one. */
  async mount(stems: Stem[], options: Partial<StageOptions> = {}): Promise<void> {
    stage?.dispose();
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;background:#0e0c10";
    document.body.replaceChildren(box);
    await new Promise<void>((resolve) => {
      stage = new Stage(box, { font: "'Plex Mono'", ...options, onReady: resolve });
      const mesh = buildBouquet(arrange(stems));
      stage.setScene({ mesh, fit: fitMesh(mesh.positions) });
    });
  },
  get stage(): Stage {
    if (!stage) throw new Error("Nothing is mounted");
    return stage;
  },

  /** Draws the same view with both renderers, shows them side by side and compares the cells. */
  async compare(stems: Stem[], view: View, cols: number, rows: number, cellW: number): Promise<Comparison> {
    const atlas = await loadAtlas(cellW);
    const mesh = buildBouquet(arrange(stems));

    const canvas = document.createElement("canvas");
    const renderer = GlRenderer.create(canvas);
    if (!renderer) throw new Error("No WebGL2");
    renderer.setGrid(cols, rows, atlas);
    renderer.setMesh(mesh);
    renderer.render(view);
    const shot = document.createElement("canvas");
    shot.width = canvas.width * 2;
    shot.height = canvas.height;
    const ctx = shot.getContext("2d")!;
    ctx.drawImage(canvas, 0, 0);
    const gpu = renderer.readCells();
    const error = renderer.gl.getError();
    if (error !== 0) throw new Error(`GL error ${error}`);
    renderer.dispose();

    const cpu = renderCells(mesh, view, cols, rows, createMatcher(atlas.coverage));
    const image = compositeCells(cpu, atlas);
    ctx.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), canvas.width, 0);
    shot.id = "shot";
    document.body.replaceChildren(shot);

    const ink = (glyph: number) => {
      let sum = 0;
      for (let i = 0; i < 8; i++) sum += atlas.coverage[glyph * 8 + i];
      return sum / 8;
    };
    const out: Comparison = { cells: cols * rows, filled: 0, outline: 0, sameGlyph: 0, colorError: 0, inkError: 0 };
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
