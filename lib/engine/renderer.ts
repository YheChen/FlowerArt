import type { Atlas, Context2D } from "./atlas";
import { compositeCells } from "./composite";
import { renderCells } from "./cpu";
import { createMatcher, type GlyphMatcher } from "./glyphs";
import type { MeshData } from "./mesh";
import type { View } from "./view";

/** What the stage needs from a renderer. WebGL2 is the normal one, the CPU is the fallback. */
export type Renderer = {
  setGrid(cols: number, rows: number, atlas: Atlas): void;
  /** `keyframes` is how many position sets will follow through `setKeyframe`. */
  setMesh(mesh: MeshData, keyframes?: number): void;
  setKeyframe(slot: number, positions: Float32Array): void;
  /** `morph` runs from the first keyframe at 0 to the last one at 1. */
  render(view: View, morph?: number): void;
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

  render(view: View, morph = 1): void {
    if (!this.mesh || !this.atlas || !this.match) return;
    const cells = renderCells(this.posed(this.mesh, morph), view, this.cols, this.rows, this.match);
    const image = compositeCells(cells, this.atlas);
    this.ctx.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  }

  /** Straight blending between keyframes is enough at this resolution. */
  private posed(mesh: MeshData, morph: number): MeshData {
    const last = this.keyframes.length - 1;
    if (last < 1) return mesh;
    const x = Math.max(0, Math.min(1, morph)) * last;
    const k = Math.min(last - 1, Math.floor(x));
    const from = this.keyframes[k];
    const to = this.keyframes[k + 1];
    if (!from || !to) return mesh;
    this.blended ??= new Float32Array(mesh.positions.length);
    const t = x - k;
    for (let i = 0; i < this.blended.length; i++) this.blended[i] = from[i] + (to[i] - from[i]) * t;
    return { ...mesh, positions: this.blended };
  }

  dispose(): void {
    this.mesh = null;
    this.keyframes = [];
  }
}
