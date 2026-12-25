import type { FlowerId } from "@/lib/bouquet/ids";
import { carnation } from "./carnation";
import { cherryBlossom } from "./cherry-blossom";
import { daisy } from "./daisy";
import { hydrangea } from "./hydrangea";
import { lavender } from "./lavender";
import { lily } from "./lily";
import { orchid } from "./orchid";
import { peony } from "./peony";
import { ranunculus } from "./ranunculus";
import { rose } from "./rose";
import { sunflower } from "./sunflower";
import { tulip } from "./tulip";
import type { Species } from "./types";

export type { Palette, Species } from "./types";

/** To add a flower: write its file, append its id in lib/bouquet/ids.ts, then add it here. */
export const SPECIES: readonly Species[] = [
  rose,
  peony,
  tulip,
  lily,
  sunflower,
  daisy,
  ranunculus,
  carnation,
  hydrangea,
  orchid,
  lavender,
  cherryBlossom,
];

const byId = new Map<number, Species>();
for (const species of SPECIES) byId.set(species.id, species);

export function getSpecies(id: FlowerId): Species {
  const found = byId.get(id);
  if (!found) throw new Error(`Unknown flower id ${id}`);
  return found;
}
