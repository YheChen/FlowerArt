import type { Stem } from "@/lib/bouquet/types";
import { GOLDEN, clamp01, lerp, normalize, type Vec3 } from "./math";
import { getSpecies } from "./species";

/** All stems cross here. The ribbon is tied around this point. */
export const BIND: Vec3 = [0, -1.55, 0];

/** Overall proportions. A few stems get a slim bouquet instead of a half empty one. */
export type Shape = {
  /** 1 for a full bouquet, down to about 0.55 for a single stem. Scales everything sideways. */
  width: number;
  /** Extra size of the heads when there are only a few. */
  head: number;
};

export function shapeFor(count: number): Shape {
  const missing = 1 - clamp01((count - 1) / 10);
  return { width: 1 - 0.45 * Math.pow(missing, 1.6), head: 1 + 0.3 * Math.pow(missing, 1.3) };
}

/**
 * Which place in the dome each stem gets. Place 0 is the top, the last place is the lowest
 * and most outward one. Stems keep their own order, except that
 *
 *   1. tall flowers in the lower part trade places with the first one in the top third, and
 *   2. large flowers in the upper half trade places with the last one in the lower half.
 *
 * Trading instead of sorting keeps most stems where they are when one flower changes.
 * This is a fixed rule: old links rely on it.
 */
export function assignSlots(stems: readonly Stem[]): number[] {
  const count = stems.length;
  const top = Math.ceil(count / 3);
  const half = Math.ceil(count / 2);
  /** Which stem sits in each slot. */
  const seated: number[] = [];
  for (let i = 0; i < count; i++) seated.push(i);
  const sizeAt = (slot: number) => getSpecies(stems[seated[slot]].f).size;
  const trade = (a: number, b: number) => {
    const kept = seated[a];
    seated[a] = seated[b];
    seated[b] = kept;
  };

  for (let slot = top; slot < count; slot++) {
    if (sizeAt(slot) !== "tall") continue;
    for (let better = 0; better < top; better++) {
      if (sizeAt(better) === "tall") continue;
      trade(slot, better);
      break;
    }
  }
  for (let slot = 0; slot < half; slot++) {
    if (sizeAt(slot) !== "large") continue;
    for (let better = count - 1; better >= half; better--) {
      if (sizeAt(better) === "large") continue;
      trade(slot, better);
      break;
    }
  }

  const slots = new Array<number>(count);
  for (let slot = 0; slot < count; slot++) slots[seated[slot]] = slot;
  return slots;
}

/** How much of the dome is used. One stem stands in the middle, six or more use all of it. */
const DOME = [0, 0.08, 0.42, 0.62, 0.78, 0.9];

/** Direction from the middle of the dome to a slot. +z is the front of the bouquet. */
export function slotDirection(slot: number, count: number): Vec3 {
  const used = count < DOME.length ? DOME[count] : 1;
  const polar = Math.acos(1 - ((slot + 0.35) / count) * 0.93 * used);
  // Turn the spiral so that a flower in the middle of the dome looks straight at the front.
  const focus = Math.round(count * 0.55 - 0.35);
  const a = Math.PI / 2 + (slot - focus) * GOLDEN;
  return [Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a)];
}

/** Turns a direction into the place on the dome where a head sits. */
function domePoint(d: Vec3, width: number): Vec3 {
  return [d[0] * 1.1 * width, d[1] * (0.62 + 0.24 * width) - 0.08, d[2] * 1.1 * width];
}

const CANDIDATES = 96;

/**
 * Directions that point between the flowers, for the greens. Each one is as far as possible
 * from every head and from the directions picked before it. `turn` gives every kind of green
 * its own set, and none of them points lower than `floor`.
 */
function gapDirections(count: number, total: number, turn: number, floor: number): Vec3[] {
  const taken: Vec3[] = [];
  for (let slot = 0; slot < count; slot++) taken.push(slotDirection(slot, count));
  const gaps: Vec3[] = [];
  while (gaps.length < total) {
    let best: Vec3 = [0, 1, 0];
    let bestRoom = -Infinity;
    for (let i = 0; i < CANDIDATES; i++) {
      const y = lerp(0.96, floor, (i + 0.5) / CANDIDATES);
      const flat = Math.sqrt(1 - y * y);
      const a = i * GOLDEN + turn;
      const d: Vec3 = [flat * Math.cos(a), y, flat * Math.sin(a)];
      let room = Infinity;
      for (const other of taken) {
        room = Math.min(room, Math.hypot(d[0] - other[0], d[1] - other[1], d[2] - other[2]));
      }
      if (room > bestRoom) {
        bestRoom = room;
        best = d;
      }
    }
    gaps.push(best);
    taken.push(best);
  }
  return gaps;
}

export type Sprig = {
  /** Deep inside the bouquet, so the stem seems to come up from the ribbon. */
  at: Vec3;
  up: Vec3;
  /** Length at which the sprig passes between the heads. */
  toDome: number;
};

export function sprigPoses(count: number, total: number, turn: number, floor = 0.16): Sprig[] {
  const { width } = shapeFor(count);
  const sprigs: Sprig[] = [];
  for (const d of gapDirections(count, total, turn, floor)) {
    const tip = domePoint(d, width);
    const at: Vec3 = [tip[0] * 0.45, lerp(-0.75, tip[1], 0.5), tip[2] * 0.45];
    const along: Vec3 = [tip[0] - at[0], tip[1] - at[1], tip[2] - at[2]];
    sprigs.push({ at, up: normalize(along), toDome: Math.hypot(along[0], along[1], along[2]) });
  }
  return sprigs;
}

export type Pose = { at: Vec3; up: Vec3; from: Vec3 };

/** Where a head sits and where it looks when the bouquet is open. */
export function headPose(slot: number, count: number, lean: number): Pose {
  const d = slotDirection(slot, count);
  const at = domePoint(d, shapeFor(count).width);
  // Heads near the top lean toward the front. Upright ones would only show their rim.
  const forward = 0.42 * d[1] * d[1];
  const up = normalize([
    d[0] * lerp(0.35, 1, lean),
    lerp(1.25, d[1] * 0.62 + 0.12, lean),
    d[2] * lerp(0.35, 1, lean) + forward * lerp(0.4, 1, lean),
  ]);
  return { at, up, from: d };
}
