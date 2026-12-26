import { BIND } from "./layout";
import { clamp01, lerp, mix, ramp, scaleRgb, smoothstep, type Rgb, type Vec3 } from "./math";
import { IDENTITY, type Mesh } from "./mesh";
import { ball } from "./petal";

export type Tones = { deep: Rgb; light: Rgb };

const SECTIONS = 12;
const FOOT = BIND[1];
/** Height of the top edge of the closed parcel. */
const TOP = 1.4;
/** From here to its end the paper is folded over. Both layers have a row of points exactly there. */
const FOLD = 5 / 6;
/** How far the folded part hangs down in front. */
const FLAP = 0.27;

/**
 * The closed parcel is wrapped the way florists do it for the way home: a cone of paper that is
 * tied at the ribbon and gets wider up to its top edge, where it is pressed flat and folded over
 * to the front. `s` runs from 0 at the ribbon to 1 at the top edge.
 */
function halfWidth(s: number): number {
  return 0.17 + 1.12 * Math.pow(s, 0.92);
}

function halfDepth(s: number): number {
  return 0.17 * (1 - s) + 1.9 * s * Math.pow(1 - s, 0.62) + 0.045 * s;
}

/** The cone is round at the ribbon. Further up its sides become creases. */
function roundness(across: number, s: number): number {
  return Math.pow(across, 1 + s);
}

/** The fold comes loose and the flat top springs open to a round mouth. */
const RELEASE = { from: 0.04, to: 0.28 };
/** Then the paper folds back. It starts in front, takes this long at every place, and the back starts this much later. */
const BACK = { from: 0.18, takes: 0.32, later: 0.22 };
/** Where the paper gives way first, a little beside the middle of the front, as if a hand had pulled there. */
const FIRST = Math.PI / 2 + 0.3;

/**
 * How far the paper has folded back at an angle around the bouquet. It only depends on the angle
 * and not on the section, so the sheet stays in one piece while it opens.
 */
export function paperOpen(angle: number, open: number): number {
  const away = 0.5 - 0.5 * Math.cos(angle - FIRST);
  return smoothstep((open - BACK.from - BACK.later * away) / BACK.takes);
}

/**
 * Keeps flowers and leaves inside the closed parcel. `open` lets them go as the paper opens.
 * Working on the finished points means no flower, however tall, can poke through.
 */
export function confine(open: number, width: number): ((x: number, y: number, z: number) => Vec3) | null {
  const hold = 1 - ramp(open, 0.28, 0.88);
  if (hold <= 0) return null;
  // Room inside the parcel at each height.
  const steps = 64;
  const wide = new Float64Array(steps + 1);
  const deep = new Float64Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    wide[i] = halfWidth(i / steps) * 0.8 * width;
    deep[i] = halfDepth(i / steps) * 0.8 * width;
  }
  const ceiling = 0.98;
  const soft = 0.45;
  return (x, y, z) => {
    if (y <= FOOT) return [x, y, z];
    const ty = y > ceiling - soft ? ceiling - soft + soft * Math.tanh((y - ceiling + soft) / soft) : y;
    const s = clamp01((ty - FOOT) / (TOP - FOOT));
    const k = Math.min(steps - 1, Math.floor(s * steps));
    const limitX = lerp(wide[k], wide[k + 1], s * steps - k);
    const tx = limitX * Math.tanh(x / limitX);
    const across = Math.sqrt(1 - Math.pow((tx * 0.8) / limitX, 2));
    const limitZ = lerp(deep[k], deep[k + 1], s * steps - k) * roundness(across, s);
    const tz = limitZ * Math.tanh(z / limitZ);
    return [lerp(x, tx, hold), lerp(y, ty, hold), lerp(z, tz, hold)];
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
  const release = ramp(open, RELEASE.from, RELEASE.to);
  // The lining ends just below the fold. Once the fold is loose it comes up to the edge of the paper.
  const reach = lerp(0.94 * FOLD, 0.97, ramp(open, 0.25, 0.375));
  const lining: Tones = { deep: mix(paper.deep, [1, 1, 1], 0.2), light: mix(paper.light, [1, 1, 1], 0.6) };
  for (let layer = 0; layer < 2; layer++) {
    const inner = layer === 1;
    const tones = inner ? lining : paper;
    for (let g = 0; g < SECTIONS; g++) {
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
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const fold = ridge(v) - 0.5;
        const point = 1 - Math.abs(v);
        const lap = 0.022 * v * Math.min(1, u * 4) - (inner ? 0.05 * Math.min(1, u * 4) : 0);

        const flare = 0.16 * Math.pow(u, 6);
        const rOpen = 0.17 + 0.98 * Math.pow(u, 0.88) + flare + 0.17 * Math.pow(u, 0.8) * fold + lap;
        const yOpen = FOOT + (inner ? 1.14 : 1.06) * u + tip * u * u * u * point * (inner ? 1 : 1.3);

        // Pressed flat and folded over. The lining lies on the inside of the paper the whole time.
        const at = inner ? u * reach : u;
        const folded = clamp01((at - FOLD) / (1 - FOLD));
        const down = folded * (FLAP - 0.3 * tip * (1 - point));
        const yClosed = folded > 0 ? TOP - down : FOOT + ((TOP - FOOT) * at) / FOLD;
        const s = clamp01((yClosed - FOOT) / (TOP - FOOT));
        const w = halfWidth(folded > 0 ? 1 : s);
        const d = halfDepth(s) * roundness(Math.abs(sin), s);
        // The folded part of the back lies on top of everything in front.
        const side = folded > 0 ? 1 : Math.sign(sin);
        const lift = folded > 0 ? 0.035 + (sin < 0 ? 0.03 : 0) : 0;
        const crease = (0.17 * Math.pow(1 - s, 1.5) * Math.min(1, s * 6) + 0.03) * fold + lap;
        const nx = cos * halfDepth(s);
        const nz = Math.abs(sin) * w;
        const n = Math.hypot(nx, nz) || 1;
        const xClosed = w * cos + (crease * nx) / n;
        // Front and back meet at the sides without a gap, so the creases end there.
        const zClosed = side * (d + ((crease * nz) / n) * Math.min(1, d / 0.05)) + lift;

        // A tall cone with an open mouth, right after the fold has come loose.
        const rTall = 0.17 + 0.96 * Math.pow(at, 0.9) + 0.13 * Math.pow(at, 0.8) * fold + lap;
        const yTall = FOOT + (TOP - FOOT) * at;

        // On its way down the edge curls outward before it settles. The lining follows the paper.
        const k = paperOpen(a, inner ? open - 0.03 : open);
        const curl = Math.sin(k * Math.PI);
        const swing = 0.4 * curl * u * u * u;
        const slim = lerp(1, width, Math.min(1, u * 3));
        const x = (lerp(lerp(xClosed, rTall * cos, release), rOpen * cos, k) + swing * cos) * slim;
        const y = lerp(lerp(yClosed, yTall, release), yOpen, k) - 0.22 * curl * Math.pow(u, 5);
        const z = (lerp(lerp(zClosed, rTall * sin, release), rOpen * sin, k) + swing * sin) * slim;
        return [x, y, z];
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
