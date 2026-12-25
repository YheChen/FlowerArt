import { readFileSync } from "node:fs";
import { COLOR, FLOWER, PAPER, RIBBON } from "@/lib/bouquet/ids";
import type { FlowerId, Stem } from "@/lib/bouquet/types";
import { buildBouquet, type Arrangement } from "@/lib/engine/bouquet";
import { rasterize } from "@/lib/engine/cpu";
import { GLYPHS, createMatcher, normalizeCoverage } from "@/lib/engine/glyphs";
import { HEAD_NONE, HEAD_WRAPPER, type MeshData } from "@/lib/engine/mesh";
import type { View } from "@/lib/engine/view";

const measured = JSON.parse(readFileSync("reference/glyphs.json", "utf8")) as number[][];

/** Fixed coverage values from the prototype (DejaVu Sans Mono), so tests need no font. */
export const testCoverage = normalizeCoverage([...GLYPHS].flatMap((ch) => measured[ch.charCodeAt(0) - 32]));
export const testMatch = createMatcher(testCoverage);

export function testView(partial: Partial<View> = {}): View {
  return { yaw: 0, pitch: 0.22, roll: 0, scale: 60, centerY: -0.35, ...partial };
}

export const MIXED: Stem[] = [
  { f: FLOWER.peony, c: COLOR.blush },
  { f: FLOWER.rose, c: COLOR.red },
  { f: FLOWER.lily, c: COLOR.pink },
  { f: FLOWER.tulip, c: COLOR.coral },
  { f: FLOWER.sunflower, c: COLOR.yellow },
  { f: FLOWER.daisy, c: COLOR.white },
];

export function arrange(stems: Stem[], partial: Partial<Arrangement> = {}): Arrangement {
  return { seed: 7, stems, greens: ["babysbreath"], paper: PAPER.kraft, ribbon: RIBBON.crimson, ...partial };
}

/** The same flower several times. */
export function many(flower: FlowerId, count: number): Stem[] {
  const stems: Stem[] = [];
  for (let i = 0; i < count; i++) stems.push({ f: flower, c: COLOR.pink });
  return stems;
}

/** FNV-1a over the raw bytes, enough to tell whether two meshes are identical. */
export function meshHash(mesh: MeshData): string {
  let h = 0x811c9dc5;
  for (const part of [mesh.positions, mesh.colors, mesh.ids, mesh.indices]) {
    const bytes = new Uint8Array(part.buffer, part.byteOffset, part.byteLength);
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  }
  return (h >>> 0).toString(16);
}

/**
 * Closes the parcel, looks at it from 8 sides and 3 heights, and lists every view that shows
 * something besides paper, ribbon and the stems below the ribbon.
 */
export function leaksOf(arrangement: Arrangement): string[] {
  const mesh = buildBouquet(arrangement, { open: 0 });
  const leaks: string[] = [];
  for (let side = 0; side < 8; side++) {
    for (const pitch of [-0.26, 0.22, 0.61]) {
      const g = rasterize(mesh, testView({ yaw: (side * Math.PI) / 4, pitch }), 120, 70);
      let paper = 0;
      let leak = 0;
      for (let i = 0; i < g.head.length; i++) {
        if (g.head[i] === HEAD_WRAPPER) paper++;
        else if (g.head[i] !== HEAD_NONE) leak++;
      }
      if (leak > 0 || paper < 5000) leaks.push(`side ${side}, pitch ${pitch}: ${leak} samples of flowers, ${paper} of paper`);
    }
  }
  return leaks;
}
