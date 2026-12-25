import { getColor } from "@/lib/bouquet/catalog";
import type { Bouquet } from "@/lib/bouquet/types";
import { GLYPHS } from "./glyphs";
import { assignSlots, headPose } from "./layout";
import { hexToRgb, lerp, mix, ramp, type Rgb, type Vec3 } from "./math";
import { createRng, hash32 } from "./rng";
import { getSpecies } from "./species";

/** How many petals come loose when the parcel opens. */
const LOOSE = 40;
/** Random stream for the petals. The bouquet uses the ones below. */
const STREAM = 1004;
/** What a petal looks like as it turns over: edge, face, other edge, flat. */
const TUMBLE = [..."(o)~"].map((sign) => GLYPHS.indexOf(sign));

export type LoosePetal = {
  from: Vec3;
  /** How far it is thrown sideways, away from the bouquet. */
  out: readonly [number, number];
  fall: number;
  /** How far it is thrown up before it sinks. */
  lift: number;
  start: number;
  life: number;
  /** Where the flutter begins, and how fast it goes. */
  phase: number;
  pace: number;
  color: Rgb;
};

/** Petals come off the flowers of this very bouquet, in their colors. All of them are gone after `seconds`. */
export function loosePetals({ stems, seed }: Pick<Bouquet, "stems" | "seed">, seconds: number): LoosePetal[] {
  const rng = createRng(hash32(seed, STREAM));
  const slots = assignSlots(stems);
  const petals: LoosePetal[] = [];
  for (let i = 0; i < LOOSE; i++) {
    const s = Math.floor(rng() * stems.length);
    const { at, up } = headPose(slots[s], stems.length, getSpecies(stems[s].f).lean ?? 1);
    const tones = getColor(stems[s].c).tones;
    const around = rng() * Math.PI * 2;
    const away = 0.12 + 0.26 * rng();
    const from: Vec3 = [
      at[0] + up[0] * 0.24 + Math.cos(around) * away,
      at[1] + up[1] * 0.24 + 0.16 * rng(),
      at[2] + up[2] * 0.24 + Math.sin(around) * away,
    ];
    const flat = Math.hypot(from[0], from[2]) || 1;
    const speed = 0.45 + 0.95 * rng();
    const start = 0.42 * seconds * rng();
    petals.push({
      from,
      out: [(from[0] / flat) * speed, (from[2] / flat) * speed],
      fall: 1.25 + 0.75 * rng(),
      lift: 0.15 + 0.35 * rng(),
      start,
      life: (seconds - start) * lerp(0.82, 1, rng()),
      phase: rng(),
      pace: 1.1 + 0.9 * rng(),
      color: mix(hexToRgb(tones[0]), hexToRgb(tones[1]), 0.6 + 0.4 * rng()),
    });
  }
  return petals;
}

/** Numbers per petal in the list for the renderers: x, y, z, glyph, r, g, b. */
export const PETAL_STRIDE = 7;

/** Writes every petal that is in the air into `out` and returns the part that was used. */
export function driftPetals(petals: readonly LoosePetal[], time: number, out: Float32Array): Float32Array {
  let n = 0;
  for (const petal of petals) {
    const age = time - petal.start;
    if (age <= 0 || age >= petal.life) continue;
    // Thrown out by the paper, then it sinks at a steady speed while it rocks from side to side.
    const thrown = 1 - Math.exp(-age / 0.45);
    const sunk = petal.fall * (age - 0.3 * (1 - Math.exp(-age / 0.3)));
    const flutter = petal.phase + age * petal.pace;
    const rock = 0.11 * Math.sin(flutter * Math.PI * 2) * Math.min(1, age * 3);
    const [ox, oz] = petal.out;
    const size = Math.hypot(ox, oz) || 1;
    const glow = ramp(age, 0, 0.12) * (1 - ramp(age / petal.life, 0.72, 1));
    out[n++] = petal.from[0] + ox * thrown - (oz / size) * rock;
    out[n++] = petal.from[1] + petal.lift * thrown - sunk;
    out[n++] = petal.from[2] + oz * thrown + (ox / size) * rock;
    out[n++] = TUMBLE[Math.floor(flutter * TUMBLE.length) % TUMBLE.length];
    for (let k = 0; k < 3; k++) out[n++] = petal.color[k] * lerp(0.12, 1, glow);
  }
  return out.subarray(0, n);
}

export function petalBuffer(): Float32Array {
  return new Float32Array(LOOSE * PETAL_STRIDE);
}
