import { buildBouquet, type Arrangement } from "./bouquet";
import { loosePetals, type LoosePetal } from "./drift";
import { clamp01, lerp, ramp } from "./math";
import { PIVOT_Y, fitMesh, type Fit } from "./view";

/** Position sets from the closed parcel to the open bouquet. The renderer blends neighbors. */
export const KEYFRAMES = 9;

/** When things happen after the tap, in seconds. How far the parcel is open follows from PACE. */
export const TIMELINE = {
  /** The parcel shakes and the bow comes loose. */
  shake: { from: 0, to: 0.6 },
  /** Loose petals drift down. */
  petals: { from: 2.6, to: 4 },
  /** The letter comes out behind the flowers. */
  letter: { from: 2.8, to: 3.4 },
  /** A quarter turn and back shows that the bouquet can be turned. */
  turn: { from: 3.4, to: 5 },
} as const;

/** Points of [seconds, openness, slope]. By 0.6 s the bow is loose, by 2.4 s the paper has folded back. */
const PACE = [
  [0, 0, 0],
  [0.6, 0.15, 0.27],
  [1.6, 0.43, 0.31],
  [2.4, 0.71, 0.33],
  [3.4, 1, 0],
] as const;

/** How far the parcel is open: a smooth curve through PACE that never goes back. */
export function openAt(time: number): number {
  if (time <= 0) return 0;
  for (let i = 1; i < PACE.length; i++) {
    const [t1, v1, s1] = PACE[i];
    if (time >= t1) continue;
    const [t0, v0, s0] = PACE[i - 1];
    const span = t1 - t0;
    const u = (time - t0) / span;
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * span * s0 + (3 * u2 - 2 * u3) * v1 + (u3 - u2) * span * s1
    );
  }
  return 1;
}

/** Everything that is different from one moment of the unwrap to the next. */
export type Moment = {
  /** 0 is the closed parcel, 1 the open bouquet. */
  open: number;
  /** Sway around the ribbon, and a turn on top of the one of the camera. */
  roll: number;
  yaw: number;
  /** How far the letter has come out, 0 to 1. */
  letter: number;
  /** Seconds since the first petal came loose, or null when none are in the air. */
  petals: number | null;
};

const SWAY = 0.022;
const SHAKE = 0.075;
/** After the reveal the bouquet swings a little to both sides, never far enough to give the letter away. */
const SWING = 0.42;
const SWING_SPEED = 0.36;
const SWING_SECONDS = 45;

export type Phase = "closed" | "opening" | "open";

/**
 * The parcel, from the tap to the open bouquet. It keeps its own clock and knows nothing about
 * the screen. The stage moves the clock, draws `moment` and uploads the keyframes.
 */
export class Unwrap {
  phase: Phase = "closed";
  /** Keyframes that are ready, by slot. */
  readonly frames: Float32Array[];
  readonly petals: LoosePetal[];
  /** The box around the closed parcel, with room to shake. It is taller than most open bouquets. */
  private readonly closed: Fit;
  /** The paper swings out further than it ends up. This is the widest it gets. */
  private widest = 0;

  /** Seconds since the parcel appeared, and since the tap. */
  private clock = 0;
  private time = 0;
  /** False once somebody has turned the bouquet, so nothing pulls it out of their hand. */
  private guided = true;

  constructor(
    private readonly arrangement: Arrangement,
    /** Positions of the open bouquet, which are the last keyframe. */
    open: Float32Array,
    /** For people who prefer less motion. Nothing moves, the parcel is simply open after the tap. */
    public calm = false,
  ) {
    this.frames = new Array<Float32Array>(KEYFRAMES);
    this.frames[0] = this.build(0);
    this.frames[KEYFRAMES - 1] = open;
    const { width, height, centerY } = fitMesh(this.frames[0]);
    // It shakes around the ribbon, so its top edge moves the furthest.
    const tall = centerY + height / 2 - PIVOT_Y;
    this.closed = { width: width + 2 * SHAKE * tall, height, centerY };
    this.petals = loosePetals(arrangement, TIMELINE.petals.to - TIMELINE.petals.from);
  }

  /** Builds one missing keyframe and returns its slot, or -1 when all are ready. */
  prepare(): number {
    for (let slot = 0; slot < KEYFRAMES; slot++) {
      if (this.frames[slot]) continue;
      this.frames[slot] = this.build(slot);
      this.widest = Math.max(this.widest, fitMesh(this.frames[slot]).width);
      return slot;
    }
    return -1;
  }

  private build(slot: number): Float32Array {
    return buildBouquet(this.arrangement, { open: slot / (KEYFRAMES - 1), positionsOnly: true }).positions;
  }

  start(): void {
    if (this.phase !== "closed") return;
    this.guided = true;
    this.time = 0;
    this.phase = "opening";
    if (this.calm) this.skip();
  }

  /** Goes straight to the open bouquet. */
  skip(): void {
    this.phase = "open";
    this.time = TIMELINE.turn.to;
  }

  /** Closes the parcel again. */
  reset(): void {
    this.phase = "closed";
    this.time = 0;
    this.guided = true;
  }

  /** Somebody took hold of it. Returns the turn that has to move into the camera, so nothing jumps. */
  release(): number {
    const { yaw } = this.moment;
    this.guided = false;
    return yaw;
  }

  /** Moves the clock. Returns false when nothing will change any more. */
  step(seconds: number): boolean {
    this.clock += seconds;
    if (this.phase === "closed") return !this.calm;
    this.time += seconds;
    const opened = this.time >= TIMELINE.petals.to;
    if (this.phase === "opening" && opened && (!this.guided || this.time >= TIMELINE.turn.to)) this.phase = "open";
    if (this.phase === "opening") return true;
    return this.guided && !this.calm && this.time < TIMELINE.turn.to + SWING_SECONDS;
  }

  get moment(): Moment {
    const { time, clock } = this;
    const moment: Moment = { open: 1, roll: 0, yaw: 0, letter: 1, petals: null };
    if (this.phase === "closed") {
      moment.open = 0;
      moment.letter = 0;
    } else if (this.phase === "opening") {
      moment.open = openAt(time);
      moment.letter = ramp(time, TIMELINE.letter.from, TIMELINE.letter.to);
      if (time > TIMELINE.petals.from && time < TIMELINE.petals.to) moment.petals = time - TIMELINE.petals.from;
    }
    if (this.calm) return moment;

    if (this.phase !== "open") {
      const { from, to } = TIMELINE.shake;
      const rest = this.phase === "closed" ? 1 : 1 - ramp(time, from, to);
      moment.roll = SWAY * Math.sin(clock * 1.5) * rest;
      if (this.phase === "opening" && time < to) moment.roll += SHAKE * Math.sin(time * 36) * Math.sin((time / to) * Math.PI);
    }
    if (this.guided) moment.yaw = this.guide(time);
    return moment;
  }

  /** The box that holds everything when the parcel is this far open. `end` is the one of the open bouquet. */
  fitAt(open: number, end: Fit): Fit {
    const { closed } = this;
    const out = ramp(open, 0.12, 0.42);
    const back = ramp(open, 0.5, 1);
    const low = ramp(open, 0.3, 0.9);
    return {
      width: lerp(lerp(closed.width, Math.max(this.widest, end.width), out), end.width, back),
      height: lerp(closed.height, end.height, low),
      centerY: lerp(closed.centerY, end.centerY, low),
    };
  }

  /** The quarter turn right after the reveal, then slow swings that come to rest at the front. */
  private guide(time: number): number {
    if (this.phase === "closed") return 0;
    const { from, to } = TIMELINE.turn;
    if (time < to) {
      const at = clamp01((time - from) / (to - from));
      return (Math.PI / 2) * (0.5 - 0.5 * Math.cos(at * Math.PI * 2));
    }
    const after = time - to;
    const strength = ramp(after, 0, 5) * (1 - ramp(after, SWING_SECONDS - 6, SWING_SECONDS));
    return SWING * Math.sin(after * SWING_SPEED) * strength;
  }
}
