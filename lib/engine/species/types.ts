import type { ColorId, FlowerId } from "@/lib/bouquet/ids";
import type { Rgb } from "../math";
import type { Frame, Mesh } from "../mesh";
import type { Rng } from "../rng";

export type Palette = { deep: Rgb; light: Rgb };

export type Species = {
  /** Wire id from lib/bouquet/ids.ts. Never change it. */
  id: FlowerId;
  name: string;
  plural: string;
  headScale: number;
  defaultColor: ColorId;
  /** Every color, the ones found in nature first. */
  colors: readonly ColorId[];
  build(mesh: Mesh, at: Frame, palette: Palette, rng: Rng): void;
};
