import { describe, expect, test } from "vitest";
import { FLOWERS } from "@/lib/bouquet/catalog";
import { customColor } from "@/lib/bouquet/color";
import { describeBouquet } from "@/lib/bouquet/describe";
import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import { cleanMessage, cleanName, countNewlines, textLength } from "@/lib/bouquet/text";

describe("cleaning typed text", () => {
  test("counts code points", () => {
    expect(textLength("abc")).toBe(3);
    expect(textLength("🌷🌹")).toBe(2);
    expect(textLength("生日快乐")).toBe(4);
  });

  test("never cuts a character in half", () => {
    expect(cleanMessage("🌷".repeat(400))).toBe("🌷".repeat(280));
    expect(cleanName("🌷".repeat(50))).toBe("🌷".repeat(40));
  });

  test("keeps at most 8 line breaks and turns the rest into spaces", () => {
    const cleaned = cleanMessage("a\n".repeat(12));
    expect(countNewlines(cleaned)).toBe(8);
    expect(cleaned.replace(/\s/g, "")).toBe("a".repeat(12));
  });

  test("normalises line endings and drops control characters", () => {
    expect(cleanMessage("a\r\nb\rc\u0000\u202e")).toBe("a\nb\nc");
    expect(cleanName("a\nb")).toBe("a b");
    expect(cleanName("\ud800x").isWellFormed()).toBe(true);
  });
});

describe("description", () => {
  const rose = { f: FLOWER.rose, c: COLOR.red };
  const lily = { f: FLOWER.lily, c: COLOR.white };
  const daisy = { f: FLOWER.daisy, c: COLOR.yellow };

  test("groups, counts and pluralises", () => {
    expect(describeBouquet({ stems: [lily, rose, rose, lily, rose], greens: [] })).toBe(
      "A bouquet of 3 red roses and 2 white lilies",
    );
    expect(describeBouquet({ stems: [rose], greens: [] })).toBe("A bouquet of 1 red rose");
    expect(describeBouquet({ stems: [rose, lily, daisy, daisy], greens: ["babysbreath", "fern"] })).toBe(
      "A bouquet of 2 yellow daisies, 1 red rose and 1 white lily, with fern and baby's breath",
    );
    expect(describeBouquet({ stems: [], greens: [] })).toBe("An empty bouquet");
  });

  test("counts two shades with the same name together", () => {
    const stems = [{ f: FLOWER.rose, c: customColor("#1f9e35") }, lily, { f: FLOWER.rose, c: customColor("#27a63d") }];
    expect(describeBouquet({ stems, greens: [] })).toBe("A bouquet of 2 green roses and 1 white lily");
  });

  test("every flower has a plural", () => {
    for (const flower of FLOWERS) expect(flower.plural.endsWith("s")).toBe(true);
  });
});
