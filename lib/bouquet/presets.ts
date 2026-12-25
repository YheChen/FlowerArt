import { createRng } from "@/lib/engine/rng";
import { COLOR, FLOWER, PAPER, RIBBON } from "./ids";
import type { Bouquet, GreenName, PaperId, RibbonId, Stem } from "./types";

/**
 * Hand-chosen combinations for "Surprise me". The first stem sits in the middle and the last
 * ones at the edge, so every list still looks finished when it is cut short.
 */
export type Preset = { name: string; stems: readonly Stem[]; greens: readonly GreenName[]; paper: PaperId; ribbon: RibbonId };

const { rose, peony, tulip, lily, sunflower, daisy, ranunculus, carnation, hydrangea, orchid, lavender, cherryBlossom } = FLOWER;
const { red, blush, pink, coral, peach, yellow, white, lilac, purple, blue } = COLOR;

const stem = (f: Stem["f"], c: Stem["c"]): Stem => ({ f, c });

/** Fewest flowers in a surprise. */
export const LEAST = 7;

/** Each one has its own pair of paper and ribbon. */
export const PRESETS: readonly Preset[] = [
  {
    name: "cottage garden",
    stems: [
      stem(peony, blush), stem(rose, red), stem(lily, white), stem(peony, pink), stem(tulip, coral), stem(rose, blush),
      stem(daisy, white), stem(peony, white), stem(lily, pink), stem(rose, red), stem(tulip, purple), stem(ranunculus, peach),
    ],
    greens: ["eucalyptus", "babysbreath"],
    paper: PAPER.kraft,
    ribbon: RIBBON.crimson,
  },
  {
    name: "sunrise",
    stems: [
      stem(ranunculus, peach), stem(rose, coral), stem(ranunculus, yellow), stem(tulip, coral), stem(peony, white),
      stem(rose, peach), stem(tulip, yellow), stem(ranunculus, coral), stem(lily, peach), stem(rose, white), stem(ranunculus, peach),
    ],
    greens: ["eucalyptus"],
    paper: PAPER.ivory,
    ribbon: RIBBON.gold,
  },
  {
    name: "meadow",
    stems: [
      stem(sunflower, yellow), stem(daisy, white), stem(lavender, purple), stem(sunflower, yellow), stem(daisy, white),
      stem(hydrangea, blue), stem(daisy, yellow), stem(lavender, lilac), stem(daisy, white), stem(sunflower, yellow), stem(lavender, purple),
    ],
    greens: ["fern", "babysbreath"],
    paper: PAPER.kraft,
    ribbon: RIBBON.forest,
  },
  {
    name: "dusk",
    stems: [
      stem(rose, purple), stem(hydrangea, lilac), stem(tulip, purple), stem(ranunculus, white), stem(lavender, purple),
      stem(rose, lilac), stem(orchid, white), stem(hydrangea, purple), stem(tulip, lilac), stem(lavender, lilac),
    ],
    greens: ["eucalyptus"],
    paper: PAPER.slate,
    ribbon: RIBBON.plum,
  },
  {
    name: "first snow",
    stems: [
      stem(rose, white), stem(peony, white), stem(ranunculus, white), stem(lily, white), stem(rose, white),
      stem(orchid, white), stem(peony, white), stem(tulip, white), stem(ranunculus, white), stem(rose, white),
    ],
    greens: ["eucalyptus", "babysbreath"],
    paper: PAPER.sage,
    ribbon: RIBBON.cream,
  },
  {
    name: "love letter",
    stems: [
      stem(rose, red), stem(rose, red), stem(rose, red), stem(ranunculus, blush), stem(rose, red), stem(carnation, red),
      stem(rose, red), stem(peony, blush), stem(rose, red), stem(ranunculus, blush), stem(rose, red), stem(rose, red),
    ],
    greens: ["babysbreath"],
    paper: PAPER.rose,
    ribbon: RIBBON.crimson,
  },
  {
    name: "early spring",
    stems: [
      stem(tulip, pink), stem(cherryBlossom, blush), stem(ranunculus, white), stem(tulip, blush), stem(daisy, white),
      stem(cherryBlossom, pink), stem(tulip, white), stem(ranunculus, pink), stem(cherryBlossom, blush), stem(tulip, pink),
    ],
    greens: ["fern"],
    paper: PAPER.ivory,
    ribbon: RIBBON.sky,
  },
  {
    name: "seaside",
    stems: [
      stem(hydrangea, blue), stem(lily, white), stem(rose, white), stem(hydrangea, lilac), stem(lavender, blue),
      stem(ranunculus, white), stem(hydrangea, blue), stem(orchid, white), stem(daisy, white), stem(lavender, purple),
    ],
    greens: ["eucalyptus", "babysbreath"],
    paper: PAPER.slate,
    ribbon: RIBBON.cream,
  },
  {
    name: "citrus",
    stems: [
      stem(ranunculus, yellow), stem(carnation, coral), stem(rose, peach), stem(ranunculus, coral), stem(daisy, white),
      stem(rose, yellow), stem(carnation, peach), stem(tulip, coral), stem(sunflower, yellow), stem(ranunculus, white), stem(rose, coral),
    ],
    greens: ["fern"],
    paper: PAPER.sage,
    ribbon: RIBBON.gold,
  },
  {
    name: "glasshouse",
    stems: [
      stem(orchid, pink), stem(orchid, white), stem(lily, pink), stem(orchid, purple), stem(ranunculus, white),
      stem(orchid, pink), stem(lily, white), stem(orchid, lilac), stem(peony, pink), stem(orchid, white),
    ],
    greens: ["fern", "eucalyptus"],
    paper: PAPER.ivory,
    ribbon: RIBBON.plum,
  },
];

/** New flowers in a combination that differs from the current one. The letter stays as it is. */
export function surprise(seed: number, current: Bouquet): Bouquet {
  const rng = createRng(seed);
  const fresh: Preset[] = [];
  for (const preset of PRESETS) {
    if (preset.paper !== current.paper || preset.ribbon !== current.ribbon) fresh.push(preset);
  }
  const { stems, greens, paper, ribbon } = fresh[Math.floor(rng() * fresh.length)];
  const count = LEAST + Math.floor(rng() * (stems.length - LEAST + 1));
  return { ...current, seed, stems: stems.slice(0, count), greens: [...greens], paper, ribbon };
}
