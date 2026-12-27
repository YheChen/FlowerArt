import type { ColorId, FlowerId, GreenName, PaperId, ResolutionId, RibbonId } from "./ids";

export type { ColorId, CustomColor, FlowerId, GreenName, PaperId, ResolutionId, RibbonId } from "./ids";

/** A deep tone for the base of a petal and a light tone for its edge, as hex colors. */
export type TonePair = readonly [deep: string, light: string];

export type Stem = { f: FlowerId; c: ColorId };

export type Bouquet = {
  v: 1;
  /** uint32, drives all randomness. */
  seed: number;
  /** 1 to 15 stems. The order sets the position in the bouquet. */
  stems: Stem[];
  greens: GreenName[];
  paper: PaperId;
  ribbon: RibbonId;
  to: string;
  from: string;
  message: string;
  /** How fine the characters are. Without it, the resolution is normal. */
  resolution?: ResolutionId;
};

export const LIMITS = {
  minStems: 1,
  maxStems: 15,
  name: 40,
  message: 280,
  newlines: 8,
} as const;
