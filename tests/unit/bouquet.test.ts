import { describe, expect, test } from "vitest";
import { FLOWER, GREEN } from "@/lib/bouquet/ids";
import type { FlowerId, GreenName, Stem } from "@/lib/bouquet/types";
import { buildBouquet, TRIANGLE_BUDGET } from "@/lib/engine/bouquet";
import { rasterize } from "@/lib/engine/cpu";
import { assignSlots } from "@/lib/engine/layout";
import { HEAD_NONE, HEAD_WRAPPER } from "@/lib/engine/mesh";
import { SPECIES } from "@/lib/engine/species";
import { fitMesh } from "@/lib/engine/view";
import { arrange, many, testView } from "./engine-fixtures";

const ALL_GREENS = Object.keys(GREEN) as GreenName[];

function stems(...flowers: FlowerId[]): Stem[] {
  return flowers.map((f) => ({ f, c: 3 }));
}

describe("slots", () => {
  const { rose, daisy, lavender, tulip, peony, hydrangea } = FLOWER;

  test("flowers of normal size keep their own order", () => {
    expect(assignSlots(stems(rose, daisy, rose, daisy, rose))).toEqual([0, 1, 2, 3, 4]);
  });

  test("a tall flower trades places with the first one at the top", () => {
    expect(assignSlots(stems(rose, daisy, rose, daisy, rose, lavender))).toEqual([5, 1, 2, 3, 4, 0]);
  });

  test("a large flower trades places with the last one at the bottom", () => {
    expect(assignSlots(stems(peony, daisy, rose, daisy, rose, daisy))).toEqual([5, 1, 2, 3, 4, 0]);
  });

  test("every slot is used once, whatever the flowers", () => {
    const mixed = stems(tulip, tulip, tulip, tulip, hydrangea, peony, lavender, lavender, peony, rose);
    expect([...assignSlots(mixed)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(assignSlots(many(tulip, 15))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });
});

describe("triangle budget", () => {
  test("15 stems of any flower with every green stay below it", () => {
    for (const species of SPECIES) {
      const mesh = buildBouquet(arrange(many(species.id, 15), { greens: ALL_GREENS }));
      expect(mesh.triangleCount, species.name).toBeLessThanOrEqual(TRIANGLE_BUDGET);
      expect(mesh.triangleCount, species.name).toBeGreaterThan(20_000);
    }
  });
});

describe("unwrap", () => {
  test("every keyframe has the same vertices as the open bouquet", () => {
    const arrangement = arrange(stems(FLOWER.rose, FLOWER.lavender, FLOWER.sunflower, FLOWER.orchid), { greens: ALL_GREENS });
    const open = buildBouquet(arrangement);
    for (const at of [0, 0.5, 1]) {
      const full = buildBouquet(arrangement, { open: at });
      const slim = buildBouquet(arrangement, { open: at, positionsOnly: true });
      expect(slim.positions).toEqual(full.positions);
      expect(slim.vertexCount).toBe(open.vertexCount);
      expect(full.indices).toEqual(open.indices);
    }
  });

  test("the closed parcel hides every flower and leaf from all sides", () => {
    const bouquets = [
      arrange(many(FLOWER.lavender, 15), { greens: ALL_GREENS }),
      arrange(many(FLOWER.sunflower, 15), { greens: ALL_GREENS }),
      arrange(many(FLOWER.cherryBlossom, 1), { greens: ALL_GREENS }),
      arrange(stems(FLOWER.lily, FLOWER.hydrangea, FLOWER.tulip), { greens: ALL_GREENS }),
    ];
    for (const bouquet of bouquets) {
      const mesh = buildBouquet(bouquet, { open: 0 });
      for (let turn = 0; turn < 8; turn++) {
        for (const pitch of [-0.26, 0.22, 0.61]) {
          const g = rasterize(mesh, testView({ yaw: (turn * Math.PI) / 4, pitch }), 120, 70);
          const seen = new Set<number>();
          for (let i = 0; i < g.head.length; i++) if (g.petal[i] !== 0) seen.add(g.head[i]);
          expect([...seen].sort((a, b) => a - b)).toEqual([HEAD_NONE, HEAD_WRAPPER]);
        }
      }
    }
  });
});

test("the picture holds the whole bouquet from every side", () => {
  const mesh = buildBouquet(arrange(many(FLOWER.cherryBlossom, 5), { greens: ALL_GREENS }));
  const fit = fitMesh(mesh.positions);
  const cols = 100;
  const rows = 60;
  const scale = Math.min((cols * 2) / fit.width, (rows * 4) / fit.height) * 0.94;
  for (let turn = 0; turn < 8; turn++) {
    const g = rasterize(mesh, testView({ yaw: (turn * Math.PI) / 4, scale, centerY: fit.centerY }), cols, rows);
    for (let x = 0; x < g.width; x++) {
      expect(g.petal[x]).toBe(0);
      expect(g.petal[(g.height - 1) * g.width + x]).toBe(0);
    }
    for (let y = 0; y < g.height; y++) {
      expect(g.petal[y * g.width]).toBe(0);
      expect(g.petal[y * g.width + g.width - 1]).toBe(0);
    }
  }
});
