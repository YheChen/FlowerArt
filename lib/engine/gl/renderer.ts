import type { Atlas } from "../atlas";
import type { CardView } from "../card";
import { BACKGROUND } from "../composite";
import type { Cells } from "../cpu";
import { PETAL_STRIDE } from "../drift";
import { GLYPH_COUNT } from "../glyphs";
import { LETTER_ROWS, type LetterBitmap } from "../letter";
import type { MeshData } from "../mesh";
import type { Frame, Renderer } from "../renderer";
import { CAMERA_DISTANCE, SUB_X, SUB_Y, viewMatrix } from "../view";
import { MeshBuffers } from "./mesh-buffers";
import { createFramebuffer, createProgram, createTexture, type Program } from "./program";
import {
  CARD_MODES,
  COMPOSITE_FS,
  FULLSCREEN_VS,
  GEOMETRY_FS,
  GEOMETRY_VS,
  GLYPH_FS,
  PETAL_FS,
  PETAL_VS,
  SHADE_FS,
} from "./shaders";

type Targets = {
  color: WebGLTexture;
  meta: WebGLTexture;
  depth: WebGLRenderbuffer;
  geometry: WebGLFramebuffer;
  tone: WebGLTexture;
  shade: WebGLFramebuffer;
  cells: WebGLTexture;
  glyphs: WebGLFramebuffer;
};

/** The four passes of section 4 of the plan, in raw WebGL2. */
export class GlRenderer implements Renderer {
  readonly gl: WebGL2RenderingContext;
  cols = 0;
  rows = 0;

  private readonly geometry: Program;
  private readonly shade: Program;
  private readonly glyph: Program;
  private readonly petal: Program;
  private readonly composite: Program;
  private readonly empty: WebGLVertexArrayObject;
  private readonly petals: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer };
  private targets: Targets | null = null;
  private atlas: Atlas | null = null;
  private atlasTexture: WebGLTexture | null = null;
  private mesh: MeshBuffers | null = null;
  private card: MeshBuffers | null = null;
  private letter: LetterBitmap | null = null;
  private letterTexture: WebGLTexture | null = null;

  /** Returns null when the browser has no WebGL2. */
  static create(canvas: HTMLCanvasElement | OffscreenCanvas): GlRenderer | null {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    }) as WebGL2RenderingContext | null;
    if (!gl) return null;
    return new GlRenderer(gl);
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.geometry = createProgram(gl, GEOMETRY_VS, GEOMETRY_FS);
    this.shade = createProgram(gl, FULLSCREEN_VS, SHADE_FS);
    this.glyph = createProgram(gl, FULLSCREEN_VS, GLYPH_FS);
    this.petal = createProgram(gl, PETAL_VS, PETAL_FS);
    this.composite = createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS);
    this.empty = gl.createVertexArray();
    this.petals = { vao: gl.createVertexArray(), buffer: gl.createBuffer() };
    gl.bindVertexArray(this.petals.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.petals.buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, PETAL_STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PETAL_STRIDE * 4, 12);
    gl.bindVertexArray(null);
    // Ids are integers, so nothing may ever mix two pixels.
    gl.disable(gl.BLEND);
    gl.disable(gl.DITHER);
    gl.disable(gl.CULL_FACE);
  }

  /** Sets the grid and the glyphs, and sizes the canvas to whole cells. */
  setGrid(cols: number, rows: number, atlas: Atlas): void {
    const { gl } = this;
    if (atlas !== this.atlas) {
      this.atlas = atlas;
      if (this.atlasTexture) gl.deleteTexture(this.atlasTexture);
      const width = atlas.cellW * GLYPH_COUNT;
      const strip = new Uint8Array(width * atlas.cellH);
      for (let g = 0; g < GLYPH_COUNT; g++) {
        for (let y = 0; y < atlas.cellH; y++) {
          const from = (g * atlas.cellH + y) * atlas.cellW;
          strip.set(atlas.alpha.subarray(from, from + atlas.cellW), y * width + g * atlas.cellW);
        }
      }
      this.atlasTexture = createTexture(gl, gl.R8, width, atlas.cellH, gl.RED, gl.UNSIGNED_BYTE, strip);
    }
    const width = cols * atlas.cellW;
    const height = rows * atlas.cellH;
    if (gl.canvas.width !== width || gl.canvas.height !== height) {
      gl.canvas.width = width;
      gl.canvas.height = height;
    }
    if (cols === this.cols && rows === this.rows && this.targets) return;
    this.cols = cols;
    this.rows = rows;
    this.freeTargets();

    const w = cols * SUB_X;
    const h = rows * SUB_Y;
    const color = createTexture(gl, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE);
    const meta = createTexture(gl, gl.RGBA16UI, w, h, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    const tone = createTexture(gl, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE);
    const cells = createTexture(gl, gl.RGBA8, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE);
    this.targets = {
      color,
      meta,
      depth,
      geometry: createFramebuffer(gl, [color, meta], depth),
      tone,
      shade: createFramebuffer(gl, [tone]),
      cells,
      glyphs: createFramebuffer(gl, [cells]),
    };
  }

  /** `keyframes` is how many position sets will follow through `setKeyframe`. */
  setMesh(mesh: MeshData, keyframes = 1): void {
    this.mesh?.dispose();
    this.mesh = new MeshBuffers(this.gl, mesh, keyframes);
  }

  setKeyframe(slot: number, positions: Float32Array): void {
    this.mesh?.setKeyframe(slot, positions);
  }

  setCard(mesh: MeshData | null): void {
    this.card?.dispose();
    this.card = mesh && new MeshBuffers(this.gl, mesh);
  }

  setLetter(bitmap: LetterBitmap | null): void {
    const { gl } = this;
    if (this.letterTexture) gl.deleteTexture(this.letterTexture);
    this.letter = bitmap;
    this.letterTexture =
      bitmap && createTexture(gl, gl.RGBA8, bitmap.width, bitmap.height, gl.RGBA, gl.UNSIGNED_BYTE, bitmap.data);
  }

  render({ view, card, open, petals }: Frame): void {
    const { gl, targets, atlas } = this;
    if (!targets || !atlas || gl.isContextLost()) return;
    const w = this.cols * SUB_X;
    const h = this.rows * SUB_Y;

    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.geometry);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.clearBufferuiv(gl.COLOR, 1, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.DEPTH, 0, [1]);
    gl.useProgram(this.geometry.handle);
    const matrix = new Float32Array(viewMatrix(view));
    gl.uniform4fv(this.geometry.uniform("uView"), matrix);
    const focal = view.scale * CAMERA_DISTANCE * 2;
    gl.uniform2f(this.geometry.uniform("uFocal"), focal / w, focal / h);
    this.mesh?.draw(open, this.geometry.uniform("uBlend"));
    if (card) {
      gl.uniform4fv(this.geometry.uniform("uView"), new Float32Array(card.matrix));
      this.card?.draw(1, this.geometry.uniform("uBlend"));
    }
    gl.disable(gl.DEPTH_TEST);

    gl.bindVertexArray(this.empty);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.shade);
    gl.useProgram(this.shade.handle);
    this.bind(this.shade, "uColor", 0, targets.color);
    this.bind(this.shade, "uMeta", 1, targets.meta);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.glyphs);
    gl.viewport(0, 0, this.cols, this.rows);
    gl.useProgram(this.glyph.handle);
    this.bind(this.glyph, "uTone", 0, targets.tone);
    this.bind(this.glyph, "uMeta", 1, targets.meta);
    gl.uniform4fv(this.glyph.uniform("uCoverage"), atlas.coverage);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (petals && petals.length > 0) {
      gl.useProgram(this.petal.handle);
      this.bind(this.petal, "uMeta", 1, targets.meta);
      gl.uniform4fv(this.petal.uniform("uView"), matrix);
      gl.uniform2f(this.petal.uniform("uFocal"), focal / w, focal / h);
      gl.uniform2f(this.petal.uniform("uGrid"), this.cols, this.rows);
      gl.bindVertexArray(this.petals.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.petals.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, petals, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, petals.length / PETAL_STRIDE);
      gl.bindVertexArray(this.empty);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.useProgram(this.composite.handle);
    this.bind(this.composite, "uCells", 0, targets.cells);
    this.bind(this.composite, "uAtlas", 1, this.atlasTexture);
    this.bind(this.composite, "uTone", 2, targets.tone);
    this.bind(this.composite, "uMeta", 3, targets.meta);
    this.bind(this.composite, "uLetter", 4, this.letterTexture);
    this.placeLetter(card);
    gl.uniform2i(this.composite.uniform("uCellSize"), atlas.cellW, atlas.cellH);
    gl.uniform1i(this.composite.uniform("uHeight"), gl.canvas.height);
    gl.uniform3f(this.composite.uniform("uBackground"), BACKGROUND[0] / 255, BACKGROUND[1] / 255, BACKGROUND[2] / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private placeLetter(card: CardView | null): void {
    const { gl, composite, letter } = this;
    const mode = card && letter ? CARD_MODES[card.mode] : CARD_MODES.none;
    gl.uniform1i(composite.uniform("uMode"), mode);
    if (!card) return;
    gl.uniform3f(composite.uniform("uThread"), card.thread[0], card.thread[1], card.thread[2]);
    gl.uniform2f(composite.uniform("uHalf"), card.halfWidth, card.halfHeight);
    gl.uniformMatrix3fv(composite.uniform("uToCard"), true, card.toCard);
    if (!letter || mode === CARD_MODES.none) return;
    gl.uniform2i(composite.uniform("uSpot"), card.x, card.y);
    gl.uniform1i(composite.uniform("uColumn"), letter.cellW);
    if (mode === CARD_MODES.text) return;
    gl.uniformMatrix3fv(composite.uniform("uToPixels"), true, card.toPixels);
    gl.uniform1f(composite.uniform("uCols"), card.cols);
    gl.uniform1i(composite.uniform("uRows"), card.lines.length);
    const spans = new Float32Array(LETTER_ROWS * 2);
    card.lines.forEach((line, row) => spans.set([line.col, line.col + line.width], row * 2));
    gl.uniform2fv(composite.uniform("uLines"), spans);
  }

  private bind(program: Program, name: string, unit: number, texture: WebGLTexture | null): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(program.uniform(name), unit);
  }

  /** Reads the glyphs of the last frame back. Slow, for tests only. */
  readCells(): Cells {
    const { gl, cols, rows, targets } = this;
    const pixels = new Uint8Array(cols * rows * 4);
    if (targets) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.glyphs);
      gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    const cells: Cells = { cols, rows, glyph: new Uint8Array(cols * rows), color: new Uint8Array(cols * rows * 3), card: null };
    for (let i = 0; i < cols * rows; i++) {
      cells.glyph[i] = pixels[i * 4 + 3];
      for (let k = 0; k < 3; k++) cells.color[i * 3 + k] = pixels[i * 4 + k];
    }
    return cells;
  }

  private freeTargets(): void {
    const { gl, targets } = this;
    if (!targets) return;
    for (const texture of [targets.color, targets.meta, targets.tone, targets.cells]) gl.deleteTexture(texture);
    for (const framebuffer of [targets.geometry, targets.shade, targets.glyphs]) gl.deleteFramebuffer(framebuffer);
    gl.deleteRenderbuffer(targets.depth);
    this.targets = null;
  }

  dispose(): void {
    const { gl } = this;
    this.freeTargets();
    this.mesh?.dispose();
    this.mesh = null;
    this.setCard(null);
    this.setLetter(null);
    if (this.atlasTexture) gl.deleteTexture(this.atlasTexture);
    gl.deleteVertexArray(this.empty);
    gl.deleteVertexArray(this.petals.vao);
    gl.deleteBuffer(this.petals.buffer);
    for (const program of [this.geometry, this.shade, this.glyph, this.petal, this.composite]) gl.deleteProgram(program.handle);
  }
}
