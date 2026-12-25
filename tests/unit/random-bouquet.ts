import { COLORS, FLOWERS, GREENS, PAPERS, RIBBONS } from "@/lib/bouquet/catalog";
import { cleanMessage, cleanName } from "@/lib/bouquet/text";
import type { Bouquet } from "@/lib/bouquet/types";

const SAMPLES = [
  "Happy birthday",
  "生日快乐，愿你天天开心",
  "お誕生日おめでとう",
  "🌷🌹👩‍👩‍👧‍👦 love",
  "Ünïcödé ñ é",
  "\"quotes\" \\slashes\\ <b>&amp;</b>",
  "مرحبا بك",
  "line\nbreak",
  "",
  "    spaced    ",
];

/** Small seeded generator so a failing case can be repeated. */
export function testRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function randomBouquet(next: () => number): Bouquet {
  const int = (n: number) => Math.floor(next() * n);
  const text = (parts: number) => {
    let out = "";
    for (let i = 0; i < parts; i++) out += `${SAMPLES[int(SAMPLES.length)]} `;
    return out;
  };
  const stems: Bouquet["stems"] = [];
  const count = 1 + int(15);
  for (let i = 0; i < count; i++) stems.push({ f: FLOWERS[int(FLOWERS.length)].id, c: COLORS[int(COLORS.length)].id });
  const greens: Bouquet["greens"] = [];
  for (const green of GREENS) if (next() < 0.5) greens.push(green.key);
  return {
    v: 1,
    seed: Math.floor(next() * 4294967296),
    stems,
    greens,
    paper: PAPERS[int(PAPERS.length)].id,
    ribbon: RIBBONS[int(RIBBONS.length)].id,
    to: cleanName(text(int(3))),
    from: cleanName(text(int(3))),
    message: cleanMessage(text(int(20))),
  };
}
