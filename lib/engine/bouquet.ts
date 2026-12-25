import { getColor, getPaper, getRibbon } from "@/lib/bouquet/catalog";
import type { Bouquet, FlowerId, Stem, TonePair } from "@/lib/bouquet/types";
import { addGreens, addLeaves } from "./greens";
import { assignSlots, BIND, headPose, shapeFor } from "./layout";
import { hexToRgb, lerp, ramp, smoothstep, type Rgb, type Vec3 } from "./math";
import { frame, HEAD_GREENS, HEAD_NONE, HEAD_WRAPPER, IDENTITY, Mesh, type MeshData } from "./mesh";
import { tube } from "./petal";
import { createRng, hash32 } from "./rng";
import { getSpecies, type Palette } from "./species";
import { addRibbon, addWrapper, confine } from "./wrapper";

/** Everything about a bouquet that changes its geometry. The letter is a separate mesh. */
export type Arrangement = Pick<Bouquet, "seed" | "stems" | "greens" | "paper" | "ribbon">;

export type BuildOptions = {
  /** 0 is the closed parcel, 1 is the open bouquet. */
  open?: number;
  /** Skips everything that is the same in every unwrap keyframe. */
  positionsOnly?: boolean;
};

/** Upper limit for 15 stems of the heaviest flowers with every green. */
export const TRIANGLE_BUDGET = 90_000;
/** What the wrapper, ribbon, leaves, stems and all three greens need at most. */
const FIXED_TRIANGLES = 17_000;
/** Petals lose subdivisions in these steps until the bouquet fits. */
const DETAIL_LEVELS = [1, 0.86, 0.74, 0.62, 0.5, 0.4];

/** Random streams. Stems use their own index, so these start well above it. */
const STREAM = { leaves: 1000, eucalyptus: 1001, fern: 1002, babysbreath: 1003 } as const;

const STEM_TOP: Rgb = [0.22, 0.46, 0.18];
const STEM_FOOT: Rgb = [0.34, 0.6, 0.26];

export function palette(tones: TonePair): Palette {
  return { deep: hexToRgb(tones[0]), light: hexToRgb(tones[1]) };
}

const measured = new Map<string, number>();

/** Triangles of one flower at a detail level. The count never depends on the seed. */
export function trianglesOf(flower: FlowerId, detail: number): number {
  const key = `${flower}:${detail}`;
  let count = measured.get(key);
  if (count === undefined) {
    const mesh = new Mesh({ detail });
    getSpecies(flower).build(mesh, IDENTITY, { deep: [0, 0, 0], light: [1, 1, 1] }, createRng(1));
    count = mesh.triangleCount;
    measured.set(key, count);
  }
  return count;
}

export function detailFor(stems: readonly Stem[]): number {
  for (const detail of DETAIL_LEVELS) {
    let total = FIXED_TRIANGLES;
    for (const stem of stems) total += trianglesOf(stem.f, detail);
    if (total <= TRIANGLE_BUDGET) return detail;
  }
  return DETAIL_LEVELS[DETAIL_LEVELS.length - 1];
}

export function buildBouquet(arrangement: Arrangement, options: BuildOptions = {}): MeshData {
  const { stems, seed } = arrangement;
  const { open = 1, positionsOnly = false } = options;
  const count = stems.length;
  const { width, head } = shapeFor(count);
  const mesh = new Mesh({ bloom: ramp(open, 0.45, 1), detail: detailFor(stems), positionsOnly });

  // Less light reaches the inside, so the flowers in front stand out from the ones behind.
  mesh.cover = (x, y, z) => {
    const q = Math.hypot(x / (1.1 * width), (y + 0.15) / 0.85, z / (1.1 * width));
    return lerp(0.35, 1, smoothstep((q - 0.45) / 0.6));
  };
  mesh.warp = confine(open, width);

  const spread = lerp(0.55, 1, ramp(open, 0.35, 0.95));
  const slots = assignSlots(stems);
  for (let i = 0; i < count; i++) {
    const rng = createRng(hash32(seed, i));
    const species = getSpecies(stems[i].f);
    const { at, up, from } = headPose(slots[i], count, species.lean ?? 1);
    const sink = species.sink ?? 0;
    const here: Vec3 = [
      at[0] * spread - up[0] * sink,
      at[1] * lerp(0.7, 1, spread) - up[1] * sink,
      at[2] * spread - up[2] * sink,
    ];
    mesh.head = i + 1;
    species.build(mesh, frame(up, here, species.headScale * head), palette(getColor(stems[i].c).tones), rng);

    mesh.head = HEAD_NONE;
    const neck: Vec3 = [here[0] - up[0] * 0.1, here[1] - up[1] * 0.1, here[2] - up[2] * 0.1];
    const bend: Vec3 = [here[0] * 0.5, lerp(here[1], BIND[1], 0.45), here[2] * 0.5];
    const reach = 0.3 * lerp(0.75, 1, width);
    const foot: Vec3 = [-from[0] * reach, -2.3 - rng() * 0.22, -from[2] * reach];
    tube(mesh, [neck, bend, BIND, foot], 0.034, (u) => (u < 0.7 ? STEM_TOP : STEM_FOOT), 5);
  }

  mesh.head = HEAD_GREENS;
  const inside = mesh.cover;
  mesh.cover = (x, y, z) => Math.max(0.68, inside(x, y, z));
  addLeaves(mesh, count, createRng(hash32(seed, STREAM.leaves)));
  addGreens(mesh, arrangement.greens, count, (name) => createRng(hash32(seed, STREAM[name])));

  mesh.warp = null;
  mesh.cover = () => 1;
  mesh.head = HEAD_WRAPPER;
  addWrapper(mesh, open, width, palette(getPaper(arrangement.paper).tones), (seed % 97) * 0.21);
  mesh.head = HEAD_NONE;
  addRibbon(mesh, open, palette(getRibbon(arrangement.ribbon).tones));
  return mesh.finish();
}
