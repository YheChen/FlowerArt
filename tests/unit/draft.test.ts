import { describe, expect, it } from "vitest";
import { editDraft, emptyBouquet, startDraft, type Draft, type DraftAction } from "@/lib/bouquet/draft";
import { COLOR, FLOWER, PAPER, RESOLUTION, RIBBON, type ResolutionId } from "@/lib/bouquet/ids";
import { LEAST, PRESETS, surprise } from "@/lib/bouquet/presets";
import { isBouquet, isDraft } from "@/lib/bouquet/schema";

const empty = () => startDraft(emptyBouquet(1));

function run(draft: Draft, ...actions: DraftAction[]): Draft {
  let next = draft;
  for (const action of actions) next = editDraft(next, action);
  return next;
}

const add = (flower: (typeof FLOWER)[keyof typeof FLOWER]): DraftAction => ({ type: "add", flower });

describe("draft", () => {
  it("adds flowers at the end and selects the new one", () => {
    const draft = run(empty(), add(FLOWER.rose), add(FLOWER.daisy));
    expect(draft.bouquet.stems).toEqual([
      { f: FLOWER.rose, c: COLOR.red },
      { f: FLOWER.daisy, c: COLOR.white },
    ]);
    expect(draft.selected).toBe(1);
  });

  it("gives another flower of the same kind the color of the last one", () => {
    const draft = run(empty(), add(FLOWER.rose), { type: "recolor", color: COLOR.yellow }, add(FLOWER.tulip), add(FLOWER.rose));
    expect(draft.bouquet.stems[2]).toEqual({ f: FLOWER.rose, c: COLOR.yellow });
  });

  it("stops at 15 stems", () => {
    let draft = empty();
    for (let i = 0; i < 20; i++) draft = editDraft(draft, add(FLOWER.daisy));
    expect(draft.bouquet.stems).toHaveLength(15);
    expect(draft.past).toHaveLength(15);
    expect(isBouquet(draft.bouquet)).toBe(true);
  });

  it("swaps a flower and keeps a color that was picked", () => {
    const natural = run(empty(), add(FLOWER.daisy), { type: "swap", flower: FLOWER.sunflower });
    expect(natural.bouquet.stems[0]).toEqual({ f: FLOWER.sunflower, c: COLOR.yellow });
    const picked = run(empty(), add(FLOWER.daisy), { type: "recolor", color: COLOR.pink }, { type: "swap", flower: FLOWER.lily });
    expect(picked.bouquet.stems[0]).toEqual({ f: FLOWER.lily, c: COLOR.pink });
  });

  it("moves the selected flower and follows it", () => {
    const start = run(empty(), add(FLOWER.rose), add(FLOWER.daisy), add(FLOWER.lily));
    const moved = editDraft(start, { type: "move", by: -1 });
    expect(moved.bouquet.stems.map((stem) => stem.f)).toEqual([FLOWER.rose, FLOWER.lily, FLOWER.daisy]);
    expect(moved.selected).toBe(1);
    expect(editDraft(start, { type: "move", by: 1 })).toBe(start);
  });

  it("selects a neighbor after removing a flower", () => {
    const start = run(empty(), add(FLOWER.rose), add(FLOWER.daisy), add(FLOWER.lily));
    expect(editDraft(start, { type: "remove" }).selected).toBe(1);
    const first = run(start, { type: "select", index: 0 }, { type: "remove" });
    expect(first.selected).toBe(0);
    expect(first.bouquet.stems[0].f).toBe(FLOWER.daisy);
    expect(run(first, { type: "remove" }, { type: "remove" }).selected).toBe(-1);
  });

  it("takes back one step at a time, with typing in one field as a single step", () => {
    const type = (field: "to" | "message", text: string): DraftAction => ({ type: "text", field, text });
    let draft = run(empty(), add(FLOWER.rose), type("message", "H"), type("message", "Hi"), type("message", "Hi!"), type("to", "Amy"));
    draft = run(draft, { type: "paper", paper: PAPER.sage }, { type: "undo" });
    expect(draft.bouquet.paper).toBe(PAPER.kraft);
    draft = editDraft(draft, { type: "undo" });
    expect(draft.bouquet).toMatchObject({ to: "", message: "Hi!" });
    draft = editDraft(draft, { type: "undo" });
    expect(draft.bouquet).toMatchObject({ message: "", stems: [{ f: FLOWER.rose }] });
    draft = editDraft(draft, { type: "undo" });
    expect(draft.bouquet.stems).toEqual([]);
    expect(editDraft(draft, { type: "undo" })).toBe(draft);
  });

  it("changes the resolution, with one move of the slider as a single step", () => {
    const start = run(empty(), add(FLOWER.rose));
    const set = (resolution: ResolutionId): DraftAction => ({ type: "resolution", resolution });
    expect(editDraft(start, set(RESOLUTION.normal))).toBe(start);
    const fine = run(start, set(RESOLUTION.high), set(RESOLUTION.higher), set(RESOLUTION.highest));
    expect(fine.bouquet.resolution).toBe(RESOLUTION.highest);
    expect(isDraft(fine.bouquet)).toBe(true);
    expect(editDraft(fine, { type: "undo" }).bouquet).toEqual(start.bouquet);
    expect(surprise(5, fine.bouquet).resolution).toBe(RESOLUTION.highest);
  });

  it("does not turn actions without an effect into undo steps", () => {
    const start = run(empty(), add(FLOWER.rose));
    expect(editDraft(start, { type: "recolor", color: COLOR.red })).toBe(start);
    expect(editDraft(start, { type: "swap", flower: FLOWER.rose })).toBe(start);
    expect(editDraft(start, { type: "ribbon", ribbon: RIBBON.crimson })).toBe(start);
    expect(editDraft(start, { type: "green", green: "fern", on: false })).toBe(start);
    expect(editDraft(start, { type: "select", index: 9 })).toBe(start);
    expect(run(start, { type: "select", index: 0 }).past).toHaveLength(1);
  });

  it("keeps text within the limits", () => {
    const long = "word ".repeat(100);
    const draft = run(empty(), { type: "text", field: "message", text: long }, { type: "text", field: "to", text: `a\nb${long}` });
    expect(isDraft(draft.bouquet)).toBe(true);
    expect(draft.bouquet.to.startsWith("a b")).toBe(true);
  });
});

describe("presets", () => {
  it("has at least 8, each with its own paper and ribbon", () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(8);
    const pairs = new Set<string>();
    for (const { paper, ribbon, stems } of PRESETS) {
      pairs.add(`${paper}:${ribbon}`);
      expect(stems.length).toBeGreaterThanOrEqual(LEAST);
      expect(stems.length).toBeLessThanOrEqual(15);
    }
    expect(pairs.size).toBe(PRESETS.length);
  });

  it("surprises with a valid bouquet that looks different and keeps the letter", () => {
    let current = { ...emptyBouquet(1), to: "Amy", message: "Hello" };
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const next = surprise(seed, current);
      expect(isBouquet(next)).toBe(true);
      expect([next.paper, next.ribbon]).not.toEqual([current.paper, current.ribbon]);
      expect(next).toMatchObject({ to: "Amy", message: "Hello", seed });
      seen.add(`${next.paper}:${next.ribbon}`);
      current = next;
    }
    expect(seen.size).toBe(PRESETS.length);
  });
});
