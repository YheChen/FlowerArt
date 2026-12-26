import { buildAtlas, type Atlas, type CanvasFactory } from "./atlas";
import type { Arrangement } from "./bouquet";
import { Camera } from "./camera";
import { nearness, viewCard, type Card, type CardView, type Reading } from "./card";
import { driftPetals, petalBuffer } from "./drift";
import { GlRenderer } from "./gl/renderer";
import { FrameGovernor, chooseGrid, resizeCell, type Grid } from "./grid";
import { attachInput } from "./input";
import { drawLetter, type LetterBitmap } from "./letter";
import { CanvasRenderer, type Renderer } from "./renderer";
import { readingOf, viewScene, type Picture, type Scene } from "./scene";
import { KEYFRAMES, Unwrap, type Moment, type Phase } from "./unwrap";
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
  /** Called when the parcel opens or closes, see `wrap`. */
  onPhase?(phase: Phase): void;
  /** Called once, when somebody has turned the back of the open bouquet to the front. */
  onBackSeen?(): void;
};

/** Space at the top and bottom that other things on the page cover, in CSS pixels. */
export type Insets = { top: number; bottom: number };

const SOFTWARE_COLS = 72;
const SOFTWARE_ROWS = 60;
/** The most steps toward finer characters that work without a graphics card. */
const SOFTWARE_FINEST = 1;
const LETTER_WEIGHT = 400;
const FADE_MS = 450;
/** The most time one frame can stand for, in seconds. */
const LONGEST_STEP = 0.25;
const CAMERA_STEP = 0.05;
/** How long the closed parcel shows before a replay starts. */
const REPLAY_MS = 750;

const REST: Moment = { open: 1, roll: 0, yaw: 0, letter: 1, petals: null };

const createCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as ReturnType<CanvasFactory>;
};

/** Safari has no idle callbacks. */
function whenIdle(work: () => void): void {
  if (typeof requestIdleCallback === "function") requestIdleCallback(work, { timeout: 500 });
  else setTimeout(work, 30);
}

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
  private steps = 0;
  private dpr = 1;
  private insets: Insets = { top: 0, bottom: 0 };
  private reading: Reading | null = null;
  private letter: { card: Card; bitmap: LetterBitmap } | null = null;
  private parcel: Unwrap | null = null;
  private phase: Phase = "open";
  private backSeen = false;
  private readonly petals = petalBuffer();
  /** The last picture, while it fades out on top of the canvas. */
  private ghost: HTMLCanvasElement | null = null;
  private replaying: ReturnType<typeof setTimeout> | undefined;
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private governor = new FrameGovernor();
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
    this.camera.spin = this.calm.matches ? 0 : (options.spin ?? 0);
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
    this.listen(this.calm, "change", () => {
      if (this.calm.matches) this.camera.spin = 0;
      if (this.parcel) this.parcel.calm = this.calm.matches;
      this.request();
    });
    this.cleanup.push(
      attachInput(this.canvas, {
        camera: this.camera,
        pixelsPerUnit: () => this.pixelsPerUnit(),
        changed: () => this.request(),
        taken: () => this.takeOver(),
        tapped: () => this.unwrap(),
      }),
    );
    this.observer = new ResizeObserver(() => this.layout());
    this.observer.observe(container);
    this.watchDensity();
    void this.loadFont();
  }

  /** Replaces the picture. The camera stays where it is. New flowers are not wrapped. */
  setScene(scene: Scene): void {
    // A new letter on the same flowers leaves their mesh on the GPU.
    const sameFlowers = scene.mesh === this.scene?.mesh;
    this.scene = scene;
    if (!sameFlowers) {
      this.parcel = null;
      this.uploadFlowers();
    }
    this.updateCard();
    this.report();
  }

  /** Puts the bouquet of the current scene into its closed parcel. A tap on it or `unwrap` opens it. */
  wrap(arrangement: Arrangement): void {
    if (!this.scene) return;
    this.parcel = new Unwrap(arrangement, this.scene.mesh.positions, this.calm.matches);
    this.uploadFlowers();
    this.prepare();
    this.report();
    this.request();
  }

  /** Opens the parcel. Does nothing when it is already open or not on the screen yet. */
  unwrap(): void {
    const { parcel } = this;
    if (!this.announced || parcel?.phase !== "closed") return;
    while (this.prepareOne());
    this.camera.spin = 0;
    if (parcel.calm) {
      this.fade(() => {
        this.camera.jumpTo(0);
        parcel.start();
      });
    } else {
      this.camera.turnTo(0);
      parcel.start();
    }
    this.report();
    this.request();
  }

  /** Shows the open bouquet without the rest of the unwrap. */
  skip(): void {
    const { parcel } = this;
    if (!parcel || parcel.phase === "open") return;
    while (this.prepareOne());
    this.fade(() => {
      this.camera.jumpTo(0);
      parcel.skip();
    });
  }

  /** Closes the parcel and opens it again. */
  replay(): void {
    const { parcel } = this;
    if (!parcel) return;
    this.fade(() => {
      this.camera.jumpTo(0);
      parcel.reset();
    });
    clearTimeout(this.replaying);
    this.replaying = setTimeout(() => this.unwrap(), REPLAY_MS);
  }

  /** Turns the bouquet to an angle, the short way round. */
  turnTo(yaw: number): void {
    this.takeOver();
    if (this.calm.matches) this.fade(() => this.camera.jumpTo(yaw));
    else this.camera.turnTo(yaw);
    this.request();
  }

  /** Keeps the flowers and the letter clear of whatever covers the edges of the canvas. */
  setInsets(insets: Insets): void {
    this.insets = insets;
    this.updateReading();
    this.request();
  }

  /** Makes the characters finer, or coarser below 0. See `resizeCell`. */
  setResolution(steps: number): void {
    if (steps === this.steps) return;
    this.steps = steps;
    // How the device did with the old size says nothing about the new one.
    this.governor = new FrameGovernor();
    this.layout();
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
    clearTimeout(this.replaying);
    this.ghost?.remove();
    this.observer.disconnect();
    for (const undo of this.cleanup) undo();
    this.renderer?.dispose();
    // Gives the GPU memory back now. Browsers allow only a few live contexts.
    if (this.renderer instanceof GlRenderer) this.renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.renderer = null;
    this.canvas.remove();
  }

  /** Another screen can have other pixels while the window keeps its size, which the observer does not notice. */
  private watchDensity(): void {
    const density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const changed = () => {
      if (this.disposed) return;
      this.request();
      this.watchDensity();
    };
    density.addEventListener("change", changed, { once: true });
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
    this.uploadFlowers();
    this.renderer?.setCard(this.scene.card ? this.scene.card.mesh : null);
    this.renderer?.setLetter(this.letter ? this.letter.bitmap : null);
  }

  private uploadFlowers(): void {
    const { scene, parcel, renderer } = this;
    if (!scene || !renderer) return;
    renderer.setMesh(scene.mesh, parcel ? KEYFRAMES : 1);
    if (!parcel) return;
    for (let slot = 0; slot < KEYFRAMES; slot++) if (parcel.frames[slot]) renderer.setKeyframe(slot, parcel.frames[slot]);
  }

  /** Builds and uploads one missing keyframe. Returns false when there was nothing left to do. */
  private prepareOne(): boolean {
    const slot = this.parcel ? this.parcel.prepare() : -1;
    if (slot < 0 || !this.parcel) return false;
    this.renderer?.setKeyframe(slot, this.parcel.frames[slot]);
    return true;
  }

  /** Prepares the keyframes one by one, whenever the page has nothing else to do. */
  private prepare(): void {
    const { parcel } = this;
    whenIdle(() => {
      if (!this.disposed && parcel === this.parcel && this.prepareOne()) this.prepare();
    });
  }

  /** Somebody turns the bouquet, so everything that moves the camera by itself stops. */
  private takeOver(): void {
    this.camera.spin = 0;
    if (this.parcel) this.camera.yaw += this.parcel.release();
  }

  /** Changes the picture while a copy of the old one fades out on top of it. */
  private fade(change: () => void): void {
    this.ghost?.remove();
    // The canvas can only be copied in the task in which it was drawn.
    this.draw();
    const ghost = document.createElement("canvas");
    ghost.width = this.canvas.width;
    ghost.height = this.canvas.height;
    ghost.getContext("2d")?.drawImage(this.canvas, 0, 0);
    ghost.style.cssText = this.canvas.style.cssText;
    ghost.style.pointerEvents = "none";
    ghost.setAttribute("aria-hidden", "true");
    this.canvas.after(ghost);
    this.ghost = ghost;
    change();
    this.draw();
    const fading = ghost.animate({ opacity: [1, 0] }, { duration: FADE_MS, easing: "ease-in-out", fill: "forwards" });
    fading.onfinish = () => ghost.remove();
    this.report();
    this.request();
  }

  /** Tells the page what happened. */
  private report(): void {
    const phase = this.parcel?.phase ?? "open";
    if (phase !== this.phase) {
      this.phase = phase;
      this.options.onPhase?.(phase);
    }
    if (!this.backSeen && phase === "open" && this.backShows()) {
      this.backSeen = true;
      this.options.onBackSeen?.();
    }
  }

  /** Whether the back faces the viewer. If there is a letter, its text has to be readable. */
  private backShows(): boolean {
    if (this.scene?.card) return this.text !== null;
    return nearness(this.camera.yaw + this.moment.yaw) > 0.5;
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
    const grid = this.software ? this.softwareGrid(width, height) : chooseGrid(width, height, this.dpr, this.steps, this.governor.quality);
    const same = grid.cols === this.grid.cols && grid.rows === this.grid.rows && grid.cellW === this.grid.cellW;
    if (!same || force) {
      if (!this.atlas || this.atlas.cellW !== grid.cellW) {
        this.atlas = buildAtlas(createCanvas, this.options.font, this.options.weight ?? 700, grid.cellW);
      }
      this.grid = grid;
      // For tests and measurements, which cannot see the grid from outside.
      this.canvas.dataset.columns = String(grid.cols);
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
    const least = Math.max((width * this.dpr) / SOFTWARE_COLS, (height * this.dpr) / SOFTWARE_ROWS / 2);
    const cellW = Math.max(3, Math.ceil(resizeCell(least, Math.min(this.steps, SOFTWARE_FINEST))));
    return {
      cellW,
      cols: Math.max(1, Math.floor((width * this.dpr) / cellW)),
      rows: Math.max(1, Math.floor((height * this.dpr) / (cellW * 2))),
    };
  }

  private picture(): Picture {
    return { ...this.grid, dpr: this.dpr, top: this.insets.top * this.dpr, bottom: this.insets.bottom * this.dpr };
  }

  private get moment(): Moment {
    return this.parcel?.moment ?? REST;
  }

  private view(scene: Scene): View {
    const { open, roll, yaw, letter } = this.moment;
    return viewScene(scene, this.picture(), this.reading, {
      yaw: this.camera.yaw + yaw,
      pitch: this.camera.pitch,
      roll,
      letter,
      fit: this.parcel ? this.parcel.fitAt(open, scene.fit) : scene.fit,
    });
  }

  private cardView(scene: Scene, view: View): CardView | null {
    const { letter } = this.moment;
    if (!scene.card || letter === 0) return null;
    const { cols, rows, cellW } = this.grid;
    return viewCard(scene.card, view, cols, rows, cellW, this.letter?.bitmap ?? null, letter);
  }

  private pixelsPerUnit(): number {
    if (!this.scene) return 1;
    return (this.view(this.scene).scale * this.grid.cellW) / SUB_X / this.dpr;
  }

  private draw(): void {
    if (!this.scene || !this.renderer || !this.atlas) return;
    const view = this.view(this.scene);
    const { open, petals } = this.moment;
    this.renderer.render({
      view,
      card: this.cardView(this.scene, view),
      open,
      petals: this.parcel && petals !== null ? driftPetals(this.parcel.petals, petals, this.petals) : null,
    });
    if (this.announced) return;
    this.announced = true;
    this.canvas.dataset.ready = "";
    this.options.onReady?.();
  }

  private tick(now: number): void {
    this.raf = 0;
    const gap = this.last === 0 ? 0 : now - this.last;
    // Slow devices drop frames instead of stretching every motion.
    const seconds = Math.min(LONGEST_STEP, (gap || 16) / 1000);
    let turning = false;
    // The springs of the camera need short steps to stay calm.
    for (let left = seconds; left > 0; left -= CAMERA_STEP) turning = this.camera.step(Math.min(CAMERA_STEP, left));
    const playing = this.parcel?.step(seconds) ?? false;
    if (this.dpr !== (window.devicePixelRatio || 1)) this.layout();
    this.draw();
    this.report();
    if (!turning && !playing) {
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
