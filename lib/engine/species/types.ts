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
  /** Shorter name for buttons, where the full one would not fit. */
  short?: string;
  headScale: number;
  /** How far the head leans outward. 1 faces away from the bouquet, 0 stands upright. */
  lean?: number;
  /** How deep the flower sits in the bouquet, for tall ones that start far below their middle. */
  sink?: number;
  /** Tall flowers go to the top of the bouquet, large ones to the outside. */
  size?: "tall" | "large";
  defaultColor: ColorId;
  /** Every color, the ones found in nature first. */
  colors: readonly ColorId[];
  /** Adds the flower to the mesh. It faces +y in the space of `at`. */
  build(mesh: Mesh, at: Frame, palette: Palette, rng: Rng): void;
};
