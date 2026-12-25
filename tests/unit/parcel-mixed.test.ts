import { expect, test } from "vitest";
import { GREEN } from "@/lib/bouquet/ids";
import type { GreenName } from "@/lib/bouquet/types";
import { SPECIES } from "@/lib/engine/species";
import { arrange, leaksOf, many } from "./engine-fixtures";
import { randomBouquet, testRng } from "./random-bouquet";

test("the closed parcel hides a single stem of any species with all greens", () => {
  const greens = Object.keys(GREEN) as GreenName[];
  for (const species of SPECIES) expect(leaksOf(arrange(many(species.id, 1), { greens })), species.name).toEqual([]);
});

test("the closed parcel hides random bouquets", () => {
  const next = testRng(5);
  for (let i = 0; i < 12; i++) expect(leaksOf(randomBouquet(next)), `bouquet ${i}`).toEqual([]);
});
