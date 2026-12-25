import type { Atlas, Context2D } from "./atlas";
import type { CardView } from "./card";
import { compositeCells } from "./composite";
import { renderCells } from "./cpu";
import { createMatcher, type GlyphMatcher } from "./glyphs";
import type { LetterBitmap } from "./letter";
import type { MeshData } from "./mesh";
import type { View } from "./view";

/** One frame. */
export type Frame = {
  view: View;
  card: CardView | null;
  /** Runs from the first keyframe at 0 to the last one at 1. */
  open: number;
  /** Loose petals, as written by `driftPetals`. */
  petals: Float32Array | null;
};

/** What the stage needs from a renderer. WebGL2 is the normal one, the CPU is the fallback. */
export type Renderer = {
  setGrid(cols: number, rows: number, atlas: Atlas): void;
  /** `keyframes` is how many position sets will follow through `setKeyframe`. */
  setMesh(mesh: MeshData, keyframes?: number): void;
  setKeyframe(slot: number, positions: Float32Array): void;
  /** The letter is a mesh of its own, so typing does not rebuild the flowers. */
  setCard(mesh: MeshData | null): void;
  setLetter(bitmap: LetterBitmap | null): void;
  render(frame: Frame): void;
  dispose(): void;
};

/** Draws with the CPU renderer into a 2D canvas, for browsers without WebGL2. */
export class CanvasRenderer implements Renderer {
  private readonly ctx: Context2D & { putImageData(image: ImageData, x: number, y: number): void };
  private cols = 0;
  private rows = 0;
  private atlas: Atlas | null = null;
  private match: GlyphMatcher | null = null;
  private mesh: MeshData | null = null;
  private card: MeshData | null = null;
  private letter: LetterBitmap | null = null;
  private keyframes: Float32Array[] = [];
  private blended: Float32Array | null = null;

  static create(canvas: HTMLCanvasElement): CanvasRenderer | null {
    const ctx = canvas.getContext("2d", { alpha: false });
    return ctx ? new CanvasRenderer(canvas, ctx) : null;
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
  ) {
    this.ctx = ctx as unknown as CanvasRenderer["ctx"];
  }

  setGrid(cols: number, rows: number, atlas: Atlas): void {
    this.cols = cols;
    this.rows = rows;
    if (atlas !== this.atlas) this.match = createMatcher(atlas.coverage);
    this.atlas = atlas;
    this.canvas.width = cols * atlas.cellW;
    this.canvas.height = rows * atlas.cellH;
  }

  setMesh(mesh: MeshData): void {
    this.mesh = mesh;
    this.keyframes = [];
    this.blended = null;
  }

  setKeyframe(slot: number, positions: Float32Array): void {
    this.keyframes[slot] = positions;
  }

  setCard(mesh: MeshData | null): void {
    this.card = mesh;
  }

  setLetter(bitmap: LetterBitmap | null): void {
    this.letter = bitmap;
  }

  render({ view, card, open, petals }: Frame): void {
    if (!this.mesh || !this.atlas || !this.match) return;
    const cells = renderCells(this.posed(this.mesh, open), view, this.cols, this.rows, this.match, {
      card: card && this.card,
      cardMatrix: card?.matrix,
      petals,
    });
    const image = compositeCells(cells, this.atlas, card, this.letter);
    this.ctx.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  }

  /** Straight blending between keyframes is enough at this resolution. */
  private posed(mesh: MeshData, open: number): MeshData {
    const last = this.keyframes.length - 1;
    if (last < 1) return mesh;
    const x = Math.max(0, Math.min(1, open)) * last;
    const k = Math.min(last - 1, Math.floor(x));
    const from = this.keyframes[k];
    const t = x - k;
    if (t === 0) return { ...mesh, positions: from };
    const to = this.keyframes[k + 1];
    this.blended ??= new Float32Array(mesh.positions.length);
    for (let i = 0; i < this.blended.length; i++) this.blended[i] = from[i] + (to[i] - from[i]) * t;
    return { ...mesh, positions: this.blended };
  }

  dispose(): void {
    this.mesh = null;
    this.card = null;
    this.keyframes = [];
  }
}
