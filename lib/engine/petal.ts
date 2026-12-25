import { normalize, type Rgb, type Vec3 } from "./math";
import { frame, place, type Frame, type Mesh } from "./mesh";

/** Width of a petal along its length. `u` is 0 at the base and 1 at the tip. */
export const PROFILES = {
  round: (u: number) =>
    Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.8 * u)), 0.6) *
    (u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) * 0.65 + 0.35 : 1),
  pointed: (u: number) => Math.pow(Math.sin(Math.PI * Math.pow(0.06 + 0.94 * u, 0.85)), 0.85),
  cup: (u: number) => Math.pow(Math.sin(Math.PI * (0.18 + 0.8 * u)), 0.7),
  strap: (u: number) => Math.min(1, 0.45 + u * 2) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 7))),
  /** Narrow claw, widest at the tip. */
  fan: (u: number) => 0.16 + 0.84 * Math.pow(Math.min(1, u * 1.12), 1.25),
} as const;

export type Profile = keyof typeof PROFILES;

export type PetalOptions = {
  /** Direction around the flower axis, in radians. */
  th: number;
  /** Where the petal starts: distance from the axis and height. */
  r0?: number;
  y0?: number;
  length: number;
  width: number;
  profile: Profile;
  /** Spine angle at the base and at the tip. 0 is flat, PI/2 is straight up. */
  a0: number;
  a1: number;
  /** How late along the petal the spine bends. */
  ease?: number;
  /** 0 is flat, 1 hugs the flower axis. */
  wrap?: number;
  minR?: number;
  /** Lifts the sides. */
  cup?: number;
  /** Raises one side and lowers the other, so petals that lie side by side still overlap. */
  twist?: number;
  /** Lowers the middle of the tip. */
  notch?: number;
  /** Relative length across the petal, for teeth and split tips. 1 is the full length. */
  edge?: (v: number) => number;
  /** Edge ruffle: depth, frequency and phase. */
  ruffle?: number;
  ruffleFreq?: number;
  phase?: number;
  nu?: number;
  nv?: number;
  color: (u: number, v: number) => Rgb;
};

const SPINE_STEPS = 24;
// A closed petal stands almost straight up and is a little shorter.
const BUD_A0 = 1.45;
const BUD_A1 = 1.62;
const BUD_LENGTH = 0.72;

/** How far outward and upward one unit of petal reaches when its spine turns from `a0` to `a1`. */
export function spineReach(a0: number, a1: number, ease = 1): { out: number; up: number } {
  let out = 0;
  let up = 0;
  for (let k = 0; k < SPINE_STEPS; k++) {
    const angle = a0 + (a1 - a0) * Math.pow((k + 0.5) / SPINE_STEPS, ease);
    out += Math.cos(angle) / SPINE_STEPS;
    up += Math.sin(angle) / SPINE_STEPS;
  }
  return { out, up };
}

/** One petal: a grid over its length and width, bent along a spine and around the flower axis. */
export function petal(mesh: Mesh, at: Frame, options: PetalOptions): void {
  const { th, r0 = 0, y0 = 0, width, wrap = 0, minR = 0.06 } = options;
  const { cup = 0, twist = 0, notch = 0, edge, ruffle = 0, ruffleFreq = 5, phase = 0, ease = 1 } = options;
  const b = mesh.bloom;
  const a0 = BUD_A0 + (options.a0 - BUD_A0) * b;
  const a1 = BUD_A1 + (options.a1 - BUD_A1) * b;
  const length = options.length * (BUD_LENGTH + (1 - BUD_LENGTH) * b);
  const profile = PROFILES[options.profile];

  // Walk the spine once. Radius and height come from summing its angle.
  const rs = new Float64Array(SPINE_STEPS + 1);
  const ys = new Float64Array(SPINE_STEPS + 1);
  rs[0] = r0;
  ys[0] = y0;
  for (let k = 0; k < SPINE_STEPS; k++) {
    const angle = a0 + (a1 - a0) * Math.pow((k + 0.5) / SPINE_STEPS, ease);
    rs[k + 1] = rs[k] + (Math.cos(angle) * length) / SPINE_STEPS;
    ys[k + 1] = ys[k] + (Math.sin(angle) * length) / SPINE_STEPS;
  }

  const cosTh = Math.cos(th);
  const sinTh = Math.sin(th);
  const point = (u: number, v: number): Vec3 => {
    const along = edge ? u * edge(v) : u;
    const k = Math.min(SPINE_STEPS - 1, Math.floor(along * SPINE_STEPS));
    const t = along * SPINE_STEPS - k;
    let r = rs[k] + (rs[k + 1] - rs[k]) * t;
    let y = ys[k] + (ys[k + 1] - ys[k]) * t;
    const side = v * width * 0.5 * profile(u);
    const wave = ruffle * u * u * Math.sin(v * ruffleFreq + phase);
    const angle = a0 + (a1 - a0) * Math.pow(u, ease);
    r -= Math.sin(angle) * wave;
    y += Math.cos(angle) * wave - notch * u * u * u * (1 - Math.abs(v)) ** 2 + cup * v * v * u + twist * v * Math.min(1, u * 3);
    let x = r;
    let z = side;
    if (wrap > 0) {
      const radius = Math.max(Math.abs(r), minR) / wrap;
      const q = side / radius;
      x = r - radius * (1 - Math.cos(q));
      z = radius * Math.sin(q);
    }
    return place(at, x * cosTh - z * sinTh, y, x * sinTh + z * cosTh);
  };
  mesh.grid(mesh.steps(options.nu ?? 10, 3), mesh.steps(options.nv ?? 8, 2), point, options.color);
}

/** A small ball, stretched along the axis by `stretch`. `u` runs from its top to its bottom. */
export function ball(
  mesh: Mesh,
  at: Frame,
  center: Vec3,
  radius: number,
  color: Rgb | ((u: number, v: number) => Rgb),
  stretch = 1,
  size = 6,
): void {
  const n = mesh.steps(size, 2);
  mesh.grid(
    n,
    n + 2,
    (u, v) => {
      const a = u * Math.PI;
      const b = v * Math.PI;
      return place(
        at,
        center[0] + radius * Math.sin(a) * Math.cos(b),
        center[1] + radius * stretch * Math.cos(a),
        center[2] + radius * Math.sin(a) * Math.sin(b),
      );
    },
    typeof color === "function" ? color : () => color,
  );
}

/** A round stem along a list of points. */
export function tube(mesh: Mesh, points: readonly Vec3[], radius: number | ((u: number) => number), color: Rgb | ((u: number) => Rgb), sides = 6): void {
  const last = points.length - 1;
  const frames: Frame[] = [];
  for (let i = 0; i <= last; i++) {
    const from = points[Math.max(0, i - 1)];
    const to = points[Math.min(last, i + 1)];
    frames.push(frame(normalize([to[0] - from[0], to[1] - from[1], to[2] - from[2]]), points[i], 1));
  }
  mesh.grid(
    last,
    sides,
    (u, v) => {
      const r = typeof radius === "function" ? radius(u) : radius;
      return place(frames[Math.round(u * last)], r * Math.cos(v * Math.PI), 0, r * Math.sin(v * Math.PI));
    },
    (u) => (typeof color === "function" ? color(u) : color),
  );
}
