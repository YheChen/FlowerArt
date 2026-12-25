import { BIND } from "./layout";
import { clamp01, lerp, mix, ramp, scaleRgb, smoothstep, type Rgb, type Vec3 } from "./math";
import { IDENTITY, type Mesh } from "./mesh";
import { ball } from "./petal";

export type Tones = { deep: Rgb; light: Rgb };

export const SECTIONS = 12;
const FOOT = BIND[1];
/** Height of the closed parcel without the tuft on top. */
const CLOSED_TOP = 1.5;

/** Radius of the closed parcel at `u` from 0 at the ribbon to 1 at the end of the paper. */
function closedRadius(u: number): number {
  if (u < 0.46) return 0.17 + 1.2 * Math.sin((u / 0.46) * (Math.PI / 2));
  if (u < 0.9) return 0.02 + 1.35 * Math.pow(Math.cos(((u - 0.46) / 0.44) * (Math.PI / 2)), 0.72);
  // Above the neck the paper opens again into a small tuft.
  return 0.02 + 0.26 * Math.pow((u - 0.9) / 0.1, 0.8);
}

function closedHeight(u: number): number {
  if (u < 0.9) return FOOT + (CLOSED_TOP - FOOT) * Math.pow(u / 0.9, 1.04);
  return CLOSED_TOP + 0.24 * ((u - 0.9) / 0.1);
}

/** The first section starts to peel at this openness, each one takes this long, and the last one starts this much later. */
const PEEL = { from: 0.1, takes: 0.3, spread: 0.36 };

/** How far section `g` has opened. The sections go one after another, not around the circle. */
export function sectionOpen(g: number, open: number): number {
  const turn = ((g * 5) % SECTIONS) / (SECTIONS - 1);
  return smoothstep((open - PEEL.from - PEEL.spread * turn) / PEEL.takes);
}

/**
 * Keeps flowers and leaves inside the closed parcel. `open` lets them go as the paper opens.
 * Working on the finished points means no flower, however tall, can poke through.
 */
export function confine(open: number, width: number): ((x: number, y: number, z: number) => Vec3) | null {
  const hold = 1 - ramp(open, 0.25, 0.86);
  if (hold <= 0) return null;
  // Room inside the parcel at each height.
  const steps = 64;
  const room = new Float64Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 0.9;
    room[i] = closedRadius(u) * 0.8 * width;
  }
  const ceiling = 1.08;
  const soft = 0.45;
  return (x, y, z) => {
    let ty = y;
    if (y > ceiling - soft) ty = ceiling - soft + soft * Math.tanh((y - ceiling + soft) / soft);
    if (y <= FOOT) return [x, y, z];
    const level = clamp01(Math.pow((ty - FOOT) / (CLOSED_TOP - FOOT), 1 / 1.04)) * steps;
    const k = Math.min(steps - 1, Math.floor(level));
    const limit = lerp(room[k], room[k + 1], level - k);
    const r = Math.hypot(x, z);
    const tr = limit * Math.tanh(r / limit);
    const squeeze = r > 1e-6 ? lerp(1, tr / r, hold) : 1;
    return [x * squeeze, lerp(y, ty, hold), z * squeeze];
  };
}

/** Each section is this much wider than its share, so neighbors overlap. */
const OVERLAP = 1.24;

/**
 * Paper in 12 overlapping sections around a tissue lining. The pleats are one zigzag around
 * the whole bouquet, with a ridge in the middle of each section. Sections follow it past
 * their own share and lie on top of the next one, so edges never cut through each other.
 */
export function addWrapper(mesh: Mesh, open: number, width: number, paper: Tones, seedTurn: number): void {
  const half = (Math.PI / SECTIONS) * OVERLAP;
  const lining: Tones = { deep: mix(paper.deep, [1, 1, 1], 0.2), light: mix(paper.light, [1, 1, 1], 0.6) };
  for (let layer = 0; layer < 2; layer++) {
    const inner = layer === 1;
    const tones = inner ? lining : paper;
    for (let g = 0; g < SECTIONS; g++) {
      const k = sectionOpen(g, open);
      // The lining sits half a section further, so its tips show between those of the paper.
      const middle = ((g + (inner ? 1 : 0.5)) * Math.PI * 2) / SECTIONS;
      // Uneven tips look folded by hand.
      const tip = 0.13 + 0.13 * Math.abs(Math.sin(g * 2.4 + seedTurn + (inner ? 1 : 0)));
      const ridge = (v: number): number => {
        const t = Math.abs(v) * OVERLAP;
        const wave = t <= 1 ? 1 - t : t - 1;
        return inner ? 1 - wave : wave;
      };
      const point = (u: number, v: number): Vec3 => {
        const a = middle + v * half;
        const fold = ridge(v) - 0.5;
        const point = 1 - Math.abs(v);
        const lap = 0.022 * v * Math.min(1, u * 4) - (inner ? 0.05 * Math.min(1, u * 4) : 0);

        const flare = 0.16 * Math.pow(u, 6);
        const rOpen = 0.17 + 0.98 * Math.pow(u, 0.88) + flare + 0.17 * Math.pow(u, 0.8) * fold + lap;
        const yOpen = FOOT + (inner ? 1.14 : 1.06) * u + tip * u * u * u * point * (inner ? 1 : 1.3);

        const full = closedRadius(u);
        const gather = 0.12 + 0.34 * ramp(u, 0.62, 0.88) * (1 - ramp(u, 0.92, 1));
        const rClosed = Math.max(0.004, full * (1 + gather * fold) + lap * Math.min(1, full * 5));
        const yClosed = closedHeight(u) + (u > 0.9 ? (u - 0.9) * 0.9 * point : 0) - (inner ? 0.03 * u : 0);

        // Halfway the section swings outward before it settles.
        const swing = Math.sin(k * Math.PI) * 0.55 * u * u;
        const r = lerp(rClosed, rOpen, k) * lerp(1, width, Math.min(1, u * 3)) + swing;
        const y = lerp(yClosed, yOpen, k);
        return [r * Math.cos(a), y, r * Math.sin(a)];
      };
      const color = (u: number, v: number): Rgb => {
        // The sheet on top throws a shadow on the one below, and its own edge catches light.
        const shadow = 1 - 0.55 * ramp(-v, 0.1, 0.72);
        const edge = 0.22 * ramp(v, 0.72, 1) + 0.25 * ramp(u, 0.93, 1);
        const shade = 0.3 + 0.55 * Math.pow(u, 0.7) + edge + (inner ? 0.15 : 0);
        return scaleRgb(mix(tones.deep, tones.light, Math.min(1, shade)), shadow);
      };
      // An even number of steps across puts a vertex on the ridge.
      mesh.grid(inner ? 12 : 18, 10, point, color);
    }
  }
}

/** A band, a knot, two loops and two tails. The bow loosens at the start of the unwrap. */
export function addRibbon(mesh: Mesh, open: number, tones: Tones): void {
  const { deep, light } = tones;
  const loose = ramp(open, 0, 0.18);
  mesh.grid(
    4,
    24,
    (u, v) => {
      const a = v * Math.PI;
      const r = 0.2 + 0.03 * Math.sin(u * Math.PI);
      return [r * Math.cos(a), FOOT - 0.09 + 0.19 * u, r * Math.sin(a)];
    },
    (u) => mix(deep, light, 0.35 + 0.5 * Math.sin(u * Math.PI)),
  );
  const front = 0.27;
  const y0 = FOOT + 0.005;
  for (const side of [1, -1]) {
    const length = lerp(0.52, 0.44, loose);
    const droop = lerp(-0.12, 0.12, loose);
    // Each loop goes out in front and comes back behind. The back half sits higher, so its
    // dark inside shows above the front half and the loop looks open.
    mesh.grid(
      16,
      6,
      (u, v) => {
        const out = Math.pow(Math.sin(u * Math.PI), 0.8);
        const facing = Math.cos(u * Math.PI);
        const w = 0.04 + 0.1 * out;
        const x = side * (0.02 + length * out * (1 - 0.16 * v * v * out));
        const y = y0 - droop * out * out + v * w - 0.075 * facing * out;
        return [x, y, front + 0.12 * facing * Math.min(1, out * 1.6) - 0.06 * out];
      },
      (u, v) => (u > 0.5 ? scaleRgb(deep, 0.75) : mix(deep, light, 0.3 + 0.65 * Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.62) - 0.25 * v * v)),
    );
    const fall = lerp(0.42, 0.74, loose);
    mesh.grid(
      12,
      6,
      (u, v) => {
        // The end of each tail is cut to a swallow tail.
        const along = u * (1 - 0.16 * (1 - Math.abs(v)) * ramp(u, 0.75, 1));
        const w = 0.035 + 0.05 * Math.min(1, along * 3);
        const x = side * (0.03 + 0.27 * Math.pow(along, 0.85) + 0.03 * Math.sin(along * 7)) + v * w;
        return [x, y0 - 0.02 - fall * along, front + 0.03 + 0.05 * Math.sin(along * 6 + side) - 0.02 * along];
      },
      (u, v) => mix(deep, light, 0.55 + 0.35 * Math.sin(u * 8 + 1 + side * 0.5) - 0.15 * v * side),
    );
  }
  ball(mesh, IDENTITY, [0, y0, front + 0.06], 0.08, (u) => mix(light, deep, u * 0.8), 1.1, 6);
}
