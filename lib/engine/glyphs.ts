/** Index 0 is the empty cell. The whole set of 95 characters looks noisy, so only these are used. */
export const GLYPHS = " .'`,:;-~_^\"/\\|()<>+=*ovxczsXYO0#%&8@$MW";
export const GLYPH_COUNT = GLYPHS.length;
export const GLYPH_DOT = 1;
export const GLYPH_TILDE = GLYPHS.indexOf("~");

/** Each of the 8 samples is matched at 8 levels. Both renderers round the same way. */
export const LEVELS = 7;

export type GlyphMatcher = (v: ArrayLike<number>, hash: number) => number;

/** Scales raw coverage so the densest sample of the set is 1. */
export function normalizeCoverage(raw: ArrayLike<number>): Float32Array {
  let top = 0;
  for (let i = 0; i < raw.length; i++) top = Math.max(top, raw[i]);
  const out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw[i] / (top || 1);
  return out;
}

/** Which of the near-equal glyphs a cell takes. It depends on the position only, so nothing shimmers. */
export function cellHash(row: number, col: number): number {
  return (row * 7 + col * 13 + ((row * col) >> 2)) % 3;
}

/** `coverage` holds 8 normalised values per glyph, in the order of GLYPHS. */
export function createMatcher(coverage: Float32Array): GlyphMatcher {
  const cache = new Map<number, number>();

  function search(key: number): number {
    const want = new Float64Array(8);
    for (let i = 7, k = key; i >= 0; i--, k = Math.floor(k / 8)) want[i] = (k % 8) / LEVELS;
    const best = [0, 0, 0];
    const dist = [Infinity, Infinity, Infinity];
    for (let g = 0; g < GLYPH_COUNT; g++) {
      let d = 0;
      for (let i = 0; i < 8; i++) {
        const e = coverage[g * 8 + i] - want[i];
        d += e * e;
      }
      for (let slot = 0; slot < 3; slot++) {
        if (d >= dist[slot]) continue;
        for (let s = 2; s > slot; s--) {
          dist[s] = dist[s - 1];
          best[s] = best[s - 1];
        }
        dist[slot] = d;
        best[slot] = g;
        break;
      }
    }
    const limit = dist[0] * 1.25 + 0.03;
    let packed = 0;
    for (let s = 0; s < 3; s++) packed |= (dist[s] <= limit ? best[s] : best[0]) << (s * 8);
    return packed;
  }

  return (v, hash) => {
    let key = 0;
    for (let i = 0; i < 8; i++) key = key * 8 + Math.min(LEVELS, Math.round(v[i] * LEVELS));
    let packed = cache.get(key);
    if (packed === undefined) {
      packed = search(key);
      cache.set(key, packed);
    }
    // A cell that shows something never turns into a gap.
    return (packed >> (hash * 8)) & 255 || GLYPH_DOT;
  };
}
