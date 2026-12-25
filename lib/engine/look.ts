/**
 * Every number that decides how the picture is shaded. The CPU renderer reads them directly
 * and the WebGL shaders are generated from them, so the two cannot drift apart.
 */
export const LOOK = {
  /** Direction toward the light, in view space: upper left, a little in front. */
  light: [-0.45, 0.72, 0.53],
  ambient: 0.36,
  diffuse: 0.74,
  /** Lets light creep around the edge of a petal. */
  wrapScale: 0.65,
  wrapBias: 0.35,

  /** A neighbor from another petal that is closer by this much draws a dark seam. */
  seamDepth: 0.012,
  seamTone: 0.1,

  /** Eight wider taps darken whatever sits behind something else. */
  occlusionStart: 0.02,
  occlusionGain: 6,
  occlusionStrength: 0.085,
  occlusionFloor: 0.12,
  /** Petals of one flower shade each other a little, flowers shade each other a lot. */
  sameHead: 0.4,
  otherHead: 2.2,

  /** Tone curve. */
  gain: 0.95,
  gamma: 1.9,
  toneBase: 0.5,
  toneColor: 0.7,
  /** Rounds off the brightest tones, so white petals in full light keep their shape. */
  shoulder: 1.5,
  /** The tone that ends up at full density. */
  white: 1.35,

  /** Cell contrast and density before glyph matching. */
  shapePower: 1.8,
  densityPower: 1.15,

  /** Brightness of the cell color: base plus a share of the mean tone. */
  colorBase: 0.45,
  colorTone: 0.95,

  /** The letter is a filled sheet, not glyphs. This is how much of the light it shows. */
  cardBase: 0.3,
  cardLight: 0.9,
} as const;

/** Offsets in samples, find seams between petals. */
export const SEAM_TAPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Offsets in samples, find what stands in front. */
export const OCCLUSION_TAPS = [
  [4, 0],
  [-4, 0],
  [0, 7],
  [0, -7],
  [3, 5],
  [-3, 5],
  [3, -5],
  [-3, -5],
] as const;

/** Soft shoulder of the tone curve. The shader has the same formula. */
export function rollOff(tone: number): number {
  return Math.min(1, (1 - Math.exp(-LOOK.shoulder * tone)) / (1 - Math.exp(-LOOK.shoulder * LOOK.white)));
}
