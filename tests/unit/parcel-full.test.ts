import { expect, test } from "vitest";
import { GREEN } from "@/lib/bouquet/ids";
import type { GreenName } from "@/lib/bouquet/types";
import { SPECIES } from "@/lib/engine/species";
import { arrange, leaksOf, many } from "./engine-fixtures";

test("the closed parcel hides 15 stems of any species with all greens", () => {
  const greens = Object.keys(GREEN) as GreenName[];
  for (const species of SPECIES) expect(leaksOf(arrange(many(species.id, 15), { greens })), species.name).toEqual([]);
});
