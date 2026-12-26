import { describe, expect, test } from "vitest";
import { FLOWER, GREEN, PAPER, RIBBON } from "@/lib/bouquet/ids";
import { cleanMessage, cleanName } from "@/lib/bouquet/text";
import type { Bouquet, GreenName, Stem } from "@/lib/bouquet/types";
import { cardColumns, cardHeight, viewCard } from "@/lib/engine/card";
import { rasterize } from "@/lib/engine/cpu";
import { chooseGrid } from "@/lib/engine/grid";
import { BITMAP_PAD, LETTER_COLUMNS, LETTER_ROWS, layoutLetter, type LetterLayout } from "@/lib/engine/letter";
import { CARD_ID, HEAD_CARD } from "@/lib/engine/mesh";
import { composeScene, readingOf, viewScene, type Picture } from "@/lib/engine/scene";
import { SPECIES } from "@/lib/engine/species";
import { SUB_X, SUB_Y } from "@/lib/engine/view";
import { LONG_MESSAGE } from "../long-message";
import { MIXED, many } from "./engine-fixtures";
import { randomBouquet, testRng } from "./random-bouquet";

function letter(message: string, to = "", from = ""): LetterLayout {
  const layout = layoutLetter({ to, from, message });
  if (!layout) throw new Error("No letter");
  return layout;
}

/** The lines as plain text, with their spaces. */
function rowsOf(layout: LetterLayout): string[] {
  return layout.lines.map((line) => {
    let text = "";
    let at = line.col;
    for (const run of line.runs) {
      text += " ".repeat(run.col - at) + run.text;
      at = run.col + run.width;
    }
    return text;
  });
}

const bare = (text: string) => text.replace(/\s/gu, "");

describe("letter text", () => {
  test("words wrap at 34 columns and long words are split", () => {
    expect(rowsOf(letter("The quick brown fox jumps over the lazy dog"))).toEqual(["The quick brown fox jumps over the", "lazy dog"]);
    const url = `see ${"x".repeat(40)} there`;
    expect(rowsOf(letter(url))).toEqual(["see", "x".repeat(34), `${"x".repeat(6)} there`]);
  });

  test("names frame the message and the sender stands on the right", () => {
    const layout = letter("\n\nHappy birthday\n\n", "Amy", "Leo");
    expect(rowsOf(layout)).toEqual(["To Amy", "", "Happy birthday", "", "From Leo"]);
    const last = layout.lines[4];
    expect(last.col + last.width).toBe(layout.cols);
  });

  test("line breaks and leading spaces of the writer stay", () => {
    expect(rowsOf(letter("one\n\n  two   three"))).toEqual(["one", "", "  two   three"]);
  });

  test("nothing to say means no card", () => {
    expect(layoutLetter({ to: "", from: " ", message: "\n \n" })).toBeNull();
  });

  test("wide characters take two columns and lines never start with closing punctuation", () => {
    const layout = letter("生日快乐愿你每天都有花开每一步都走得稳稳，当当外婆说等你回来包饺子。");
    for (const line of layout.lines) {
      expect(line.width).toBeLessThanOrEqual(LETTER_COLUMNS);
      for (const run of line.runs) expect(run.width).toBe(2);
      expect(line.runs[0].text).not.toMatch(/[，。]/u);
    }
    expect(letter("👩‍👩‍👧‍👦🌷❤️🇨🇭").lines[0].width).toBe(8);
  });

  test("right to left text stays in one piece on the right", () => {
    const layout = letter("Hello there, friend\nمرحبا بك");
    const [run, ...others] = layout.lines[1].runs;
    expect(others).toEqual([]);
    expect(run.text).toBe("مرحبا بك");
    expect(run.align).toBe("right");
    expect(run.col + run.width).toBe(layout.cols);
  });

  test("no text gets lost and every letter fits, whatever people write", () => {
    const next = testRng(99);
    for (let i = 0; i < 400; i++) {
      const { to, from, message } = randomBouquet(next);
      const layout = layoutLetter({ to, from, message });
      if (!layout) continue;
      const whole = [to.trim() && `To${to}`, message, from.trim() && `From${from}`].join("");
      expect(bare(rowsOf(layout).join(""))).toBe(bare(whole));
      expect(layout.cols).toBeLessThanOrEqual(LETTER_COLUMNS);
      expect(layout.rows).toBeLessThanOrEqual(LETTER_ROWS);
      for (const line of layout.lines) expect(line.col + line.width).toBeLessThanOrEqual(layout.cols);
    }
  });

  test("the longest possible letters still have room", () => {
    const name = cleanName("字".repeat(40));
    const messages = ["字".repeat(280), "\nword".repeat(60), `${"a".repeat(17)} ${"b".repeat(18)} `.repeat(10), "\n".repeat(8) + "字".repeat(280)];
    for (const text of messages) {
      const layout = letter(`x${cleanMessage(text)}`.slice(0, 280), name, name);
      expect(layout.rows).toBeLessThanOrEqual(LETTER_ROWS);
    }
  });
});

const SCREENS: { name: string; width: number; height: number; dpr: number }[] = [
  { name: "laptop", width: 1440, height: 900, dpr: 1 },
  { name: "phone", width: 390, height: 844, dpr: 2 },
];

function bouquet(stems: Stem[], message: string): Bouquet {
  return {
    v: 1,
    seed: 7,
    stems,
    greens: Object.keys(GREEN) as GreenName[],
    paper: PAPER.kraft,
    ribbon: RIBBON.crimson,
    to: "Amy",
    from: "Leo",
    message,
  };
}

function pictureOf(screen: (typeof SCREENS)[number]): Picture {
  return { ...chooseGrid(screen.width, screen.height, screen.dpr), dpr: screen.dpr, top: 0, bottom: 0 };
}

describe("letter on the back", () => {
  const cases: [string, Bouquet][] = [];
  for (const species of SPECIES) cases.push([`15 x ${species.name}`, bouquet(many(species.id, 15), LONG_MESSAGE)]);
  for (const count of [1, 2, 4, 7]) cases.push([`${count} roses`, bouquet(many(FLOWER.rose, count), LONG_MESSAGE)]);
  cases.push(["a short note", bouquet(MIXED, "Hi")]);

  for (const screen of SCREENS) {
    test(`280 characters are free of flowers and large enough on a ${screen.name}`, () => {
      expect([...LONG_MESSAGE]).toHaveLength(280);
      for (const [name, one] of cases) {
        const scene = composeScene(one);
        const picture = pictureOf(screen);
        const { cols, rows, cellW, dpr } = picture;
        const reading = readingOf(scene, picture);
        if (!scene.card || !reading) throw new Error("No letter");
        expect(reading.column / dpr, name).toBeGreaterThanOrEqual(8);

        const view = viewScene(scene, picture, reading, { yaw: Math.PI, pitch: 0.22 });
        const { layout } = scene.card;
        const size = { cellW: reading.column, width: (layout.cols + 2 * BITMAP_PAD) * reading.column, height: 0, data: new Uint8Array() };
        const card = viewCard(scene.card, view, cols, rows, cellW, size);
        expect(card.mode, name).toBe("text");

        const g = rasterize(scene.mesh, view, cols, rows);
        rasterize(scene.card.mesh, view, cols, rows, g);
        // Every sample under the text has to be the card.
        const pixel = cellW / SUB_X;
        const left = Math.floor((card.x + BITMAP_PAD * reading.column) / pixel);
        const right = Math.ceil((card.x + (layout.cols + BITMAP_PAD) * reading.column) / pixel);
        const top = Math.floor((card.y + BITMAP_PAD * 2 * reading.column) / pixel);
        const bottom = Math.ceil((card.y + (layout.rows + BITMAP_PAD) * 2 * reading.column) / pixel);
        expect(left, name).toBeGreaterThanOrEqual(0);
        expect(top, name).toBeGreaterThanOrEqual(0);
        expect(right, name).toBeLessThan(cols * SUB_X);
        expect(bottom, name).toBeLessThan(rows * SUB_Y);
        let covered = 0;
        for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) if (g.petal[y * g.width + x] !== CARD_ID) covered++;
        expect(covered, name).toBe(0);
      }
    });
  }

  test("the front does not give the letter away", () => {
    const scene = composeScene(bouquet(MIXED, LONG_MESSAGE));
    const picture = pictureOf(SCREENS[0]);
    const view = viewScene(scene, picture, readingOf(scene, picture), { yaw: 0, pitch: 0.22 });
    const g = rasterize(scene.mesh, view, picture.cols, picture.rows);
    rasterize(scene.card!.mesh, view, picture.cols, picture.rows, g);
    let filled = 0;
    let card = 0;
    for (let i = 0; i < g.petal.length; i++) {
      if (g.petal[i] === 0) continue;
      filled++;
      if (g.head[i] === HEAD_CARD) card++;
    }
    expect(card / filled).toBeLessThan(0.02);
  });

  test("a long letter stays inside a low window", () => {
    const scene = composeScene(bouquet(MIXED, `${LONG_MESSAGE.slice(0, 200)}\n\n\n\n\n\n\n\n${LONG_MESSAGE.slice(0, 70)}`));
    const grid = chooseGrid(800, 380, 2);
    const picture: Picture = { ...grid, dpr: 2, top: 0, bottom: 80 };
    const reading = readingOf(scene, picture)!;
    const height = cardHeight(scene.card!.layout) * reading.column;
    expect(height).toBeLessThanOrEqual(grid.rows * grid.cellW * 2 - 80);
    expect(cardColumns(scene.card!.layout) * reading.column).toBeLessThanOrEqual(grid.cols * grid.cellW);
  });
});
