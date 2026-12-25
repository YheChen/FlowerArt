import { fitFont, type CanvasFactory } from "./atlas";

/**
 * Turns the text of the letter into lines of whole columns. Widths come from Unicode
 * properties and not from a font, so the card has the same size on every device.
 */

/** The longest line, in columns. Wide characters take two. */
export const LETTER_COLUMNS = 34;
/** Room for the longest message with the most line breaks, plus both names. */
export const LETTER_ROWS = 40;
/** Short notes still get a card of this width. */
const LEAST_COLUMNS = 12;

export type LetterText = { to: string; from: string; message: string };

/** Text that is drawn in one go. `col` and `width` are columns. */
export type LetterRun = { text: string; col: number; width: number; align: "left" | "center" | "right" };
export type LetterLine = { runs: LetterRun[]; col: number; width: number };
export type LetterLayout = { cols: number; rows: number; lines: LetterLine[] };

/** One character as a person sees it, which can be many code points. */
type Mark = { text: string; width: number; space: boolean };

const WIDE =
  /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1b000}-\u{1b2ff}\u{1f200}-\u{1f2ff}\u{20000}-\u{3fffd}]/u;
const EMOJI = /[\p{Emoji_Presentation}\p{Regional_Indicator}\ufe0f\u20e3]/u;
const INVISIBLE = /^[\p{Mark}\p{Format}]+$/u;

/** Scripts whose characters can be drawn one by one from left to right. */
const SEPARATE =
  /^[\p{Script=Common}\p{Script=Inherited}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Armenian}\p{Script=Georgian}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\p{Script=Thai}\p{Script=Lao}]*$/u;
const RIGHT_TO_LEFT = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

/** Punctuation that never starts or ends a line of Chinese, Japanese or Korean. */
const NOT_FIRST = /^[!%),.:;?\]}¢°’”…‥、。々〉》」』】〕〗〙〞ゝゞーァィゥェォッャュョぁぃぅぇぉっゃゅょ！％），．：；？］｝～]/u;
const NOT_LAST = /^[([{£¥‘“〈《「『【〔〖〘〝（［｛]/u;

const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

function marksOf(text: string): Mark[] {
  const parts: string[] = [];
  if (segmenter) for (const part of segmenter.segment(text)) parts.push(part.segment);
  else parts.push(...text);
  const marks: Mark[] = [];
  for (const part of parts) {
    if (INVISIBLE.test(part)) continue;
    marks.push({ text: part, width: WIDE.test(part) || EMOJI.test(part) ? 2 : 1, space: /^\s+$/u.test(part) });
  }
  return marks;
}

/** Whether a new line may start with `next`. */
function mayBreak(before: Mark, next: Mark): boolean {
  if (before.space) return true;
  if (before.width === 1 && next.width === 1) return before.text === "-";
  return !NOT_FIRST.test(next.text) && !NOT_LAST.test(before.text);
}

/** Greedy word wrap. Leading spaces stay, spaces at a break disappear. */
function wrap(paragraph: string): Mark[][] {
  const marks = marksOf(paragraph);
  const lines: Mark[][] = [];
  let start = 0;
  do {
    let width = 0;
    let end = start;
    let cut = -1;
    while (end < marks.length && width + marks[end].width <= LETTER_COLUMNS) {
      width += marks[end].width;
      end++;
      if (end < marks.length && mayBreak(marks[end - 1], marks[end])) cut = end;
    }
    if (end < marks.length && !marks[end].space) {
      // A word that is longer than a whole line is split where the line ends.
      if (cut > start) end = cut;
    }
    let last = end;
    while (last > start && marks[last - 1].space) last--;
    lines.push(marks.slice(start, last));
    start = end;
    while (start < marks.length && marks[start].space) start++;
  } while (start < marks.length);
  return lines;
}

function widthOf(marks: Mark[]): number {
  let width = 0;
  for (const mark of marks) width += mark.width;
  return width;
}

function isRightToLeft(text: string): boolean {
  const letter = /\p{Letter}/u.exec(text);
  return letter !== null && RIGHT_TO_LEFT.test(letter[0]);
}

function setLine(marks: Mark[], col: number): LetterLine {
  const width = widthOf(marks);
  let text = "";
  for (const mark of marks) text += mark.text;
  const runs: LetterRun[] = [];
  if (SEPARATE.test(text)) {
    let at = col;
    for (const mark of marks) {
      if (!mark.space) runs.push({ text: mark.text, col: at, width: mark.width, align: "center" });
      at += mark.width;
    }
  } else {
    // Joined or reordered scripts only come out right when the browser draws the whole line.
    runs.push({ text, col, width, align: isRightToLeft(text) ? "right" : "left" });
  }
  return { runs, col, width };
}

function isBlank(text: string): boolean {
  return text.trim() === "";
}

/** Lays out "To", the message and "From". Returns null when there is nothing to say. */
export function layoutLetter({ to, from, message }: LetterText): LetterLayout | null {
  const paragraphs = isBlank(message) ? [] : message.split("\n");
  while (paragraphs.length > 0 && isBlank(paragraphs[0])) paragraphs.shift();
  while (paragraphs.length > 0 && isBlank(paragraphs[paragraphs.length - 1])) paragraphs.pop();

  type Draft = { marks: Mark[]; end: boolean };
  const drafts: Draft[] = [];
  const add = (text: string, end: boolean) => {
    for (const marks of wrap(text)) drafts.push({ marks, end });
  };
  if (!isBlank(to)) add(`To ${to.trim()}`, false);
  if (paragraphs.length > 0) {
    if (drafts.length > 0) add("", false);
    for (const paragraph of paragraphs) add(paragraph, isRightToLeft(paragraph));
  }
  if (!isBlank(from)) {
    if (drafts.length > 0) add("", false);
    add(`From ${from.trim()}`, true);
  }
  if (drafts.length === 0) return null;

  let widest = 0;
  for (const draft of drafts) widest = Math.max(widest, widthOf(draft.marks));
  const cols = Math.max(LEAST_COLUMNS, widest);
  const left = Math.floor((cols - widest) / 2);
  const lines: LetterLine[] = [];
  for (const { marks, end } of drafts) lines.push(setLine(marks, end ? left + widest - widthOf(marks) : left));
  return { cols, rows: lines.length, lines };
}

export type LetterBitmap = {
  /** Size of one column in device pixels. Rows are twice as tall. */
  cellW: number;
  width: number;
  height: number;
  /** Straight RGBA. The text has one empty cell around it, and a single "~" sits in the last row. */
  data: Uint8ClampedArray | Uint8Array;
};

/** Empty cells around the text, so accents and emoji are not cut off at the edge. */
export const BITMAP_PAD = 1;
const INK = "#3c1c28";

/** Draws the text at device resolution. It is never matched to other glyphs, so any character works. */
export function drawLetter(createCanvas: CanvasFactory, layout: LetterLayout, family: string, weight: number, cellW: number): LetterBitmap {
  const cellH = cellW * 2;
  const width = (layout.cols + BITMAP_PAD * 2) * cellW;
  const height = (layout.rows + BITMAP_PAD * 2 + 1) * cellH;
  const ctx = createCanvas(width, height).getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  const { font, baseline } = fitFont(ctx, family, weight, cellW, cellH);
  ctx.font = font;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  layout.lines.forEach((line, row) => {
    const y = (row + BITMAP_PAD) * cellH + baseline;
    for (const run of line.runs) {
      const room = run.width * cellW;
      const x = (run.col + BITMAP_PAD) * cellW + (run.align === "left" ? 0 : run.align === "right" ? room : room / 2);
      ctx.textAlign = run.align;
      ctx.direction = run.align === "right" ? "rtl" : "ltr";
      ctx.fillText(run.text, x, y, room);
    }
  });
  ctx.textAlign = "center";
  ctx.fillText("~", cellW / 2, height - cellH + baseline);
  return { cellW, width, height, data: ctx.getImageData(0, 0, width, height).data };
}
