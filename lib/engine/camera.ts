import { DEFAULT_PITCH } from "./view";

const DEG = Math.PI / 180;
export const PITCH_MIN = -15 * DEG;
export const PITCH_MAX = 35 * DEG;
export const KEY_STEP = 15 * DEG;

/** Time in seconds for a flick to lose most of its speed. */
const GLIDE = 0.45;
const STILL = 0.015;
/** Stiffness of the pull toward a target angle. */
const PULL = 5.2;

/** Shortest signed distance between two angles, in -PI to PI. */
export function angleDelta(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  if (d < -Math.PI) return d + Math.PI * 2;
  return d;
}

/** Turns drags, flicks, keys and scripted moves into a yaw and a pitch. No limits on yaw. */
export class Camera {
  yaw = 0;
  pitch = DEFAULT_PITCH;
  /** Radians per second while nobody is touching the picture. */
  spin = 0;

  private yawSpeed = 0;
  private pitchSpeed = 0;
  private yawTarget: number | null = null;
  private pitchTarget: number | null = null;
  private held = false;
  private spinNow = 0;

  grab(): void {
    this.held = true;
    this.yawSpeed = 0;
    this.pitchSpeed = 0;
    this.yawTarget = null;
    this.pitchTarget = null;
    this.spinNow = 0;
  }

  drag(yaw: number, pitch: number): void {
    this.yaw += yaw;
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch + pitch));
  }

  release(yawSpeed: number, pitchSpeed: number): void {
    this.held = false;
    this.yawSpeed = yawSpeed;
    this.pitchSpeed = pitchSpeed;
  }

  /** Moves by one key step. Repeated keys add up. */
  nudge(step: number): void {
    this.yawTarget = (this.yawTarget ?? this.yaw) + step;
  }

  /** Eases to an angle by the shortest way round and levels the pitch. */
  turnTo(yaw: number): void {
    this.yawTarget = this.yaw + angleDelta(this.yaw, yaw);
    this.pitchTarget = DEFAULT_PITCH;
  }

  jumpTo(yaw: number, pitch = DEFAULT_PITCH): void {
    this.grab();
    this.held = false;
    this.yaw = yaw;
    this.pitch = pitch;
  }

  /** Advances by `dt` seconds. Returns false once everything has come to rest. */
  step(dt: number): boolean {
    if (this.held) return false;
    let moving = false;

    if (this.yawTarget !== null) {
      // Critically damped spring: starts gently and never overshoots.
      const pull = PULL * PULL * (this.yawTarget - this.yaw) - 2 * PULL * this.yawSpeed;
      this.yawSpeed += pull * dt;
      this.yaw += this.yawSpeed * dt;
      moving = true;
      if (Math.abs(this.yawTarget - this.yaw) < 0.002 && Math.abs(this.yawSpeed) < STILL) {
        this.yaw = this.yawTarget;
        this.yawTarget = null;
        this.yawSpeed = 0;
      }
    } else if (Math.abs(this.yawSpeed) > STILL) {
      this.yaw += this.yawSpeed * dt;
      this.yawSpeed *= Math.exp(-dt / GLIDE);
      moving = true;
    } else {
      this.yawSpeed = 0;
      if (this.spin !== 0 || this.spinNow !== 0) {
        this.spinNow += (this.spin - this.spinNow) * Math.min(1, dt * 1.5);
        if (this.spin === 0 && Math.abs(this.spinNow) < 0.002) this.spinNow = 0;
        this.yaw += this.spinNow * dt;
        moving = true;
      }
    }

    if (this.pitchTarget !== null) {
      this.pitch += (this.pitchTarget - this.pitch) * Math.min(1, dt * 4);
      moving = true;
      if (Math.abs(this.pitchTarget - this.pitch) < 0.002) this.pitchTarget = null;
    } else if (Math.abs(this.pitchSpeed) > STILL) {
      this.drag(0, this.pitchSpeed * dt);
      this.pitchSpeed *= Math.exp(-dt / GLIDE);
      moving = true;
    }
    return moving;
  }
}
