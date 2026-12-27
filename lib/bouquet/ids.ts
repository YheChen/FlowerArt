/**
 * Wire ids. They are written into every shared link, so they are append-only:
 * never renumber one, never reuse one, only add new numbers at the end.
 */
export const FLOWER = {
  rose: 1,
  peony: 2,
  tulip: 3,
  lily: 4,
  sunflower: 5,
  daisy: 6,
  ranunculus: 7,
  carnation: 8,
  hydrangea: 9,
  orchid: 10,
  lavender: 11,
  cherryBlossom: 12,
} as const;

export const COLOR = {
  red: 1,
  blush: 2,
  pink: 3,
  coral: 4,
  peach: 5,
  yellow: 6,
  white: 7,
  lilac: 8,
  purple: 9,
  blue: 10,
} as const;

export const PAPER = {
  kraft: 1,
  ivory: 2,
  rose: 3,
  sage: 4,
  slate: 5,
} as const;

export const RIBBON = {
  crimson: 1,
  cream: 2,
  gold: 3,
  forest: 4,
  sky: 5,
  plum: 6,
  pink: 7,
} as const;

export const GREEN = {
  eucalyptus: 1,
  fern: 2,
  babysbreath: 3,
} as const;

/** Links without a resolution are normal. */
export const RESOLUTION = {
  lowest: 1,
  low: 2,
  normal: 3,
  high: 4,
  higher: 5,
  highest: 6,
} as const;

/** A color that somebody picked themselves, see `color.ts`. It can stand wherever a color from a list can. */
export type CustomColor = number & { readonly custom: true };

export type FlowerId = (typeof FLOWER)[keyof typeof FLOWER];
export type ColorId = (typeof COLOR)[keyof typeof COLOR] | CustomColor;
export type PaperId = (typeof PAPER)[keyof typeof PAPER] | CustomColor;
export type RibbonId = (typeof RIBBON)[keyof typeof RIBBON] | CustomColor;
export type GreenName = keyof typeof GREEN;
export type ResolutionId = (typeof RESOLUTION)[keyof typeof RESOLUTION];
