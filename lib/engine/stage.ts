import { buildAtlas, type Atlas, type CanvasFactory } from "./atlas";
import { Camera } from "./camera";
import { viewCard, type Card, type CardView, type Reading } from "./card";
import { GlRenderer } from "./gl/renderer";
import { FrameGovernor, chooseGrid, type Grid } from "./grid";
import { attachInput } from "./input";
import { drawLetter, type LetterBitmap } from "./letter";
import { CanvasRenderer, type Renderer } from "./renderer";
import { readingOf, viewScene, type Picture, type Scene } from "./scene";
import { SUB_X, type View } from "./view";

export type StageOptions = {
  /** CSS family of the glyph font. It has to be declared in a stylesheet. */
  font: string;
  weight?: number;
  /** Forces the CPU renderer. */
  software?: boolean;
  /** Turns slowly by itself, in radians per second, until somebody takes over. */
  spin?: number;
  /** Called once when the first picture is on screen. */
  onReady?(): void;
};

/** Space at the top and bottom that other things on the page cover, in CSS pixels. */
export type Insets = { top: number; bottom: number };

const SOFTWARE_COLS = 72;
const SOFTWARE_ROWS = 60;
const LETTER_WEIGHT = 400;

const createCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as ReturnType<CanvasFactory>;
};

/**
 * Owns the canvas, its size, the camera and the draw loop. It knows nothing about React and
 * draws only when something changed.
 */
export class Stage {
  canvas: HTMLCanvasElement;
  readonly camera = new Camera();

  private renderer: Renderer | null = null;
  private software = false;
  private scene: Scene | null = null;
  private atlas: Atlas | null = null;
  private grid: Grid = { cols: 0, rows: 0, cellW: 0 };
  private dpr = 1;
  private insets: Insets = { top: 0, bottom: 0 };
  private reading: Reading | null = null;
  private letter: { card: Card; bitmap: LetterBitmap } | null = null;
  private readonly governor = new FrameGovernor();
  private readonly observer: ResizeObserver;
  private readonly cleanup: (() => void)[] = [];
  private fontReady = false;
  private disposed = false;
  private announced = false;
  private raf = 0;
  private last = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly options: StageOptions,
  ) {
    this.canvas = this.createCanvas();
    this.camera.spin = options.spin ?? 0;
    this.software = options.software ?? false;

    try {
      this.createRenderer();
    } catch {
      // The driver rejected a shader. The canvas already belongs to WebGL, so the fallback needs a new one.
      this.canvas.remove();
      this.canvas = this.createCanvas();
      this.software = true;
      this.createRenderer();
    }
    this.listen(this.canvas, "webglcontextlost", (event) => {
      event.preventDefault();
      this.stop();
      this.renderer = null;
    });
    this.listen(this.canvas, "webglcontextrestored", () => {
      this.createRenderer();
      this.layout(true);
    });
    this.listen(document, "visibilitychange", () => {
      if (document.hidden) this.stop();
      else this.request();
    });
    this.cleanup.push(
      attachInput(this.canvas, {
        camera: this.camera,
        pixelsPerUnit: () => this.pixelsPerUnit(),
        changed: () => this.request(),
        taken: () => {
          this.camera.spin = 0;
        },
      }),
    );
    this.observer = new ResizeObserver(() => this.layout());
    this.observer.observe(container);
    void this.loadFont();
  }

  /** Replaces the picture. The camera stays where it is. */
  setScene(scene: Scene): void {
    // A new letter on the same flowers leaves their mesh on the GPU.
    if (scene.mesh !== this.scene?.mesh) this.renderer?.setMesh(scene.mesh);
    this.scene = scene;
    this.updateCard();
  }

  /** Keeps the flowers and the letter clear of whatever covers the edges of the canvas. */
  setInsets(insets: Insets): void {
    this.insets = insets;
    this.updateReading();
    this.request();
  }

  /** Text size and zoom of the letter, for tests. */
  get textSize(): Reading | null {
    return this.reading;
  }

  /** The text on screen and its top left pixel, or null while the card is turned away. For tests. */
  get text(): { bitmap: LetterBitmap; x: number; y: number } | null {
    if (!this.scene || !this.letter) return null;
    const view = this.cardView(this.scene, this.view(this.scene));
    return view?.mode === "text" ? { bitmap: this.letter.bitmap, x: view.x, y: view.y } : null;
  }

  /** Draws one frame as soon as the browser is ready for it. */
  request(): void {
    if (this.raf !== 0 || this.disposed || document.hidden) return;
    this.raf = requestAnimationFrame((now) => this.tick(now));
  }

  get size(): Grid {
    return this.grid;
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.observer.disconnect();
    for (const undo of this.cleanup) undo();
    this.renderer?.dispose();
    // Gives the GPU memory back now. Browsers allow only a few live contexts.
    if (this.renderer instanceof GlRenderer) this.renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.renderer = null;
    this.canvas.remove();
  }

  private listen(target: EventTarget, type: string, handler: (event: Event) => void): void {
    target.addEventListener(type, handler);
    this.cleanup.push(() => target.removeEventListener(type, handler));
  }

  private createCanvas(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.tabIndex = 0;
    canvas.style.position = "absolute";
    canvas.style.touchAction = "none";
    canvas.style.imageRendering = "pixelated";
    this.container.append(canvas);
    return canvas;
  }

  private createRenderer(): void {
    this.renderer = this.software ? null : GlRenderer.create(this.canvas);
    if (!this.renderer) {
      this.renderer = CanvasRenderer.create(this.canvas);
      this.software = true;
    }
    if (!this.scene) return;
    this.renderer?.setMesh(this.scene.mesh);
    this.renderer?.setCard(this.scene.card ? this.scene.card.mesh : null);
    this.renderer?.setLetter(this.letter ? this.letter.bitmap : null);
  }

  private updateCard(): void {
    const card = this.scene?.card ?? null;
    this.renderer?.setCard(card?.mesh ?? null);
    this.updateReading();
    this.request();
    if (!card) return;
    // Letters outside the basic font files arrive later. The text is drawn again when they do.
    let text = "";
    for (const line of card.layout.lines) for (const run of line.runs) text += run.text;
    const font = `${LETTER_WEIGHT} 20px ${this.options.font}`;
    if (document.fonts.check(font, text)) return;
    document.fonts.load(font, text).then(
      () => {
        if (this.disposed || this.scene?.card !== card) return;
        this.letter = null;
        this.updateReading();
        this.request();
      },
      () => undefined,
    );
  }

  /** Chooses the text size for the current canvas and draws the text if something changed. */
  private updateReading(): void {
    const card = this.scene?.card ?? null;
    if (!card || !this.scene || this.grid.cols === 0) {
      this.reading = null;
      if (this.letter) this.renderer?.setLetter(null);
      this.letter = null;
      return;
    }
    const reading = readingOf(this.scene, this.picture());
    this.reading = reading;
    if (!reading || (this.letter?.card === card && this.letter.bitmap.cellW === reading.column)) return;
    const bitmap = drawLetter(createCanvas, card.layout, this.options.font, LETTER_WEIGHT, reading.column);
    this.letter = { card, bitmap };
    this.renderer?.setLetter(bitmap);
  }

  private async loadFont(): Promise<void> {
    try {
      await document.fonts.load(`${this.options.weight ?? 700} 20px ${this.options.font}`);
    } catch {
      // The fallback font still gives a readable picture.
    }
    if (this.disposed) return;
    this.fontReady = true;
    this.layout(true);
  }

  /** Fits the grid to the container. The canvas always covers whole device pixels. */
  private layout(force = false): void {
    if (this.disposed || !this.fontReady || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width < 8 || height < 8) return;
    this.dpr = window.devicePixelRatio || 1;
    const grid = this.software ? this.softwareGrid(width, height) : chooseGrid(width, height, this.dpr, this.governor.quality);
    const same = grid.cols === this.grid.cols && grid.rows === this.grid.rows && grid.cellW === this.grid.cellW;
    if (!same || force) {
      if (!this.atlas || this.atlas.cellW !== grid.cellW) {
        this.atlas = buildAtlas(createCanvas, this.options.font, this.options.weight ?? 700, grid.cellW);
      }
      this.grid = grid;
      this.renderer.setGrid(grid.cols, grid.rows, this.atlas);
      this.updateReading();
    }
    const { style } = this.canvas;
    const w = grid.cols * grid.cellW;
    const h = grid.rows * grid.cellW * 2;
    style.width = `${w / this.dpr}px`;
    style.height = `${h / this.dpr}px`;
    style.left = `${Math.floor((width * this.dpr - w) / 2) / this.dpr}px`;
    style.top = `${Math.floor((height * this.dpr - h) / 2) / this.dpr}px`;
    // Resizing clears a canvas, so it is redrawn before the browser paints.
    if (!same || force) this.draw();
    this.request();
  }

  private softwareGrid(width: number, height: number): Grid {
    const cellW = Math.max(
      3,
      Math.floor(Math.max((width * this.dpr) / SOFTWARE_COLS, (height * this.dpr) / SOFTWARE_ROWS / 2)),
    );
    return {
      cellW,
      cols: Math.max(1, Math.floor((width * this.dpr) / cellW)),
      rows: Math.max(1, Math.floor((height * this.dpr) / (cellW * 2))),
    };
  }

  private picture(): Picture {
    return { ...this.grid, dpr: this.dpr, top: this.insets.top * this.dpr, bottom: this.insets.bottom * this.dpr };
  }

  private view(scene: Scene): View {
    return viewScene(scene, this.picture(), this.reading, this.camera.yaw, this.camera.pitch);
  }

  private cardView(scene: Scene, view: View): CardView | null {
    const { cols, rows, cellW } = this.grid;
    return scene.card && viewCard(scene.card, view, cols, rows, cellW, this.letter?.bitmap ?? null);
  }

  private pixelsPerUnit(): number {
    if (!this.scene) return 1;
    return (this.view(this.scene).scale * this.grid.cellW) / SUB_X / this.dpr;
  }

  private draw(): void {
    if (!this.scene || !this.renderer || !this.atlas) return;
    const view = this.view(this.scene);
    this.renderer.render(view, this.cardView(this.scene, view));
    if (this.announced) return;
    this.announced = true;
    this.canvas.dataset.ready = "";
    this.options.onReady?.();
  }

  private tick(now: number): void {
    this.raf = 0;
    const gap = this.last === 0 ? 0 : now - this.last;
    const moving = this.camera.step(Math.min(0.05, (gap || 16) / 1000));
    this.draw();
    if (!moving) {
      this.last = 0;
      this.governor.pause();
      return;
    }
    this.last = now;
    if (gap > 0 && !this.software && this.governor.sample(gap)) this.layout();
    this.request();
  }

  private stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.last = 0;
    this.governor.pause();
  }
}
