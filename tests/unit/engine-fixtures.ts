import { readFileSync } from "node:fs";
import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import type { Stem } from "@/lib/bouquet/types";
import { GLYPHS, createMatcher, normalizeCoverage } from "@/lib/engine/glyphs";
import type { MeshData } from "@/lib/engine/mesh";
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

/** FNV-1a over the raw bytes, enough to tell whether two meshes are identical. */
export function meshHash(mesh: MeshData): string {
  let h = 0x811c9dc5;
  for (const part of [mesh.positions, mesh.colors, mesh.ids, mesh.indices]) {
    const bytes = new Uint8Array(part.buffer, part.byteOffset, part.byteLength);
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  }
  return (h >>> 0).toString(16);
}
