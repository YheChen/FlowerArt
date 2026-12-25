import type { FlowerId } from "@/lib/bouquet/ids";
import { daisy } from "./daisy";
import { lily } from "./lily";
import { peony } from "./peony";
import { rose } from "./rose";
import { sunflower } from "./sunflower";
import { tulip } from "./tulip";
import type { Species } from "./types";

export type { Palette, Species } from "./types";

/** To add a flower: write its file, append its id in lib/bouquet/ids.ts, then add it here. */
export const SPECIES: readonly Species[] = [rose, peony, tulip, lily, sunflower, daisy];

const byId = new Map<number, Species>();
for (const species of SPECIES) byId.set(species.id, species);

export function getSpecies(id: FlowerId): Species {
  const found = byId.get(id);
  if (!found) throw new Error(`Unknown flower id ${id}`);
  return found;
}
