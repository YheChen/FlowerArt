import { describe, expect, test } from "vitest";
import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { buildBouquet } from "@/lib/engine/bouquet";
import { rasterize, renderCells, shade } from "@/lib/engine/cpu";
import { GLYPHS, cellHash, createMatcher } from "@/lib/engine/glyphs";
import { compose, frame, IDENTITY, Mesh, place } from "@/lib/engine/mesh";
import { createRng, hash32 } from "@/lib/engine/rng";
import { MIXED, arrange, meshHash, testCoverage, testMatch, testView } from "./engine-fixtures";

describe("frame", () => {
  test("turns +y to the given direction and keeps lengths", () => {
    const up = [0.48, 0.6, -0.64] as const;
    const m = frame(up, [1, 2, 3], 2);
    const tip = place(m, 0, 1, 0);
    expect(tip[0]).toBeCloseTo(1 + 0.96);
    expect(tip[1]).toBeCloseTo(2 + 1.2);
    expect(tip[2]).toBeCloseTo(3 - 1.28);
    const side = place(m, 1, 0, 0);
    expect(Math.hypot(side[0] - 1, side[1] - 2, side[2] - 3)).toBeCloseTo(2);
  });

  test("compose applies the inner frame first", () => {
    const outer = frame([0, 1, 0], [5, 0, 0], 3);
    const inner = frame([0, 1, 0], [0, 1, 0], 2);
    expect(place(compose(outer, inner), 1, 0, 0)).toEqual([11, 3, 0]);
    expect(place(compose(outer, IDENTITY), 1, 1, 1)).toEqual([8, 3, 3]);
  });
});

describe("determinism", () => {
  test("the same bouquet gives the same mesh", () => {
    const hash = meshHash(buildBouquet(arrange(MIXED)));
    expect(meshHash(buildBouquet(arrange(MIXED)))).toBe(hash);
    expect(meshHash(buildBouquet(arrange(MIXED, { seed: 8 })))).not.toBe(hash);
  });

  test("streams of nearby seeds and stems are unrelated", () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 40; seed++) for (let stem = 0; stem < 40; stem++) seen.add(hash32(seed, stem));
    expect(seen.size).toBe(1600);
    expect(createRng(1)()).not.toBe(createRng(2)());
  });
});

describe("mesh", () => {
  test("keyframes only differ in position", () => {
    const full = new Mesh();
    const moved = new Mesh({ positionsOnly: true });
    for (const mesh of [full, moved]) {
      mesh.grid(3, 4, (u, v) => [u, v, 0], () => [1, 0, 0]);
      mesh.grid(2, 2, (u, v) => [u, v, 1], () => [0, 1, 0]);
    }
    expect(moved.finish().vertexCount).toBe(full.finish().vertexCount);
    expect(moved.finish().positions).toEqual(full.finish().positions);
    expect(moved.finish().indices.length).toBe(0);
    expect(full.finish().triangleCount).toBe(3 * 4 * 2 + 2 * 2 * 2);
  });
});

describe("cpu renderer", () => {
  const mesh = buildBouquet(arrange(MIXED));

  test("draws every head and leaves the corners empty", () => {
    const g = rasterize(mesh, testView(), 120, 60);
    const heads = new Set<number>();
    for (const yaw of [0, 1.6, 3.1, 4.7]) for (const h of rasterize(mesh, testView({ yaw }), 120, 60).head) heads.add(h);
    for (let i = 1; i <= MIXED.length; i++) expect(heads.has(i)).toBe(true);
    expect(g.petal[0]).toBe(0);
    expect(shade(g)[0]).toBe(0);
  });

  test("a cell with something in it is never a space", () => {
    const g = rasterize(mesh, testView(), 90, 45);
    const cells = renderCells(mesh, testView(), 90, 45, testMatch);
    for (let r = 0; r < 45; r++) {
      for (let c = 0; c < 90; c++) {
        let hits = 0;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) if (g.petal[(r * 4 + j) * g.width + c * 2 + i]) hits++;
        expect(cells.glyph[r * 90 + c] > 0).toBe(hits > 0);
      }
    }
  });

  test("two renders of the same view are identical", () => {
    const a = renderCells(mesh, testView({ yaw: 1 }), 80, 40, testMatch);
    const b = renderCells(mesh, testView({ yaw: 1 }), 80, 40, createMatcher(testCoverage));
    expect(a.glyph).toEqual(b.glyph);
    expect(a.color).toEqual(b.color);
  });
});

describe("glyph matching", () => {
  const nameOf = (v: number[]) => GLYPHS[testMatch(v, 0)];

  test("shape decides, not only brightness", () => {
    expect("_.,".includes(nameOf([0, 0, 0, 0, 0, 0, 0.4, 0.4]))).toBe(true);
    expect("^\"'`~*".includes(nameOf([0.5, 0.5, 0.1, 0.1, 0, 0, 0, 0]))).toBe(true);
    expect("@W$M8&%#".includes(nameOf([1, 1, 1, 1, 1, 1, 1, 1]))).toBe(true);
  });

  test("an all dark but covered cell becomes a dot", () => {
    expect(nameOf([0, 0, 0, 0, 0, 0, 0, 0])).toBe(".");
  });

  test("variety depends on the position only", () => {
    expect(cellHash(10, 20)).toBe(cellHash(10, 20));
    const seen = new Set<number>();
    for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) seen.add(cellHash(r, c));
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});

test("one flower does not change the others", () => {
  const before = buildBouquet(arrange(MIXED));
  const swapped = MIXED.map((stem, i) => (i === 1 ? { f: FLOWER.daisy, c: COLOR.pink } : stem));
  const after = buildBouquet(arrange(swapped));
  const pick = (mesh: typeof before, head: number) => {
    const out: number[] = [];
    for (let i = 0; i < mesh.vertexCount; i++) {
      if (mesh.ids[i * 2 + 1] === head) out.push(mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]);
    }
    return out;
  };
  for (const head of [1, 3, 4, 5, 6]) expect(pick(after, head)).toEqual(pick(before, head));
  expect(pick(after, 2)).not.toEqual(pick(before, 2));
});
