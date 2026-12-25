import { LIMITS } from "./types";

/**
 * Text length is counted in code points. UTF-16 units would charge two for most emoji,
 * and grapheme clusters have no upper size, which would break the payload cap.
 */
export function textLength(text: string): number {
  return Array.from(text).length;
}

function clip(text: string, max: number): string {
  let out = "";
  let count = 0;
  for (const ch of text) {
    if (count === max) break;
    out += ch;
    count++;
  }
  return out;
}

// Control characters, line and paragraph separators, and the marks that can reorder nearby text.
const UNSAFE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g;

function tidy(text: string): string {
  return text.toWellFormed().replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(UNSAFE, "");
}

export function hasUnsafeText(text: string): boolean {
  UNSAFE.lastIndex = 0;
  const found = UNSAFE.test(text);
  UNSAFE.lastIndex = 0;
  return found || !text.isWellFormed();
}

export function countNewlines(text: string): number {
  let count = 0;
  for (const ch of text) if (ch === "\n") count++;
  return count;
}

/** Makes anything a person can type or paste fit the To and From fields. */
export function cleanName(text: string): string {
  return clip(tidy(text).replace(/\n+/g, " "), LIMITS.name);
}

/** Makes anything a person can type or paste fit the message field. */
export function cleanMessage(text: string): string {
  let newlines = 0;
  let out = "";
  for (const ch of tidy(text)) {
    if (ch === "\n") {
      newlines++;
      // Past the limit a line break becomes a space, so pasted text keeps its words apart.
      out += newlines > LIMITS.newlines ? " " : ch;
    } else {
      out += ch;
    }
  }
  return clip(out, LIMITS.message);
}
