import { Inflate, deflateSync, strFromU8, strToU8 } from "fflate";
import * as z from "zod/mini";
import { greenFromId } from "./catalog";
import { GREEN, RESOLUTION } from "./ids";
import { bouquetSchema } from "./schema";
import type { Bouquet, GreenName } from "./types";

/**
 * Link format, version 1:
 *
 *   tuple -> JSON -> deflate-raw -> base64url
 *   [1, seed, [f, c, f, c, ...], [green ids], paper, ribbon, to, from, message, resolution, check]
 *
 * Colors, paper and ribbon are ids from `ids.ts`, or 0x1000000 + rgb if somebody picked their own.
 *
 * The resolution came later. It is left out when it is normal, so old links still mean the same.
 *
 * `check` is a hash of everything before it. Deflate has no checksum of its own, so without
 * it a damaged link could open as a slightly wrong bouquet instead of an error page.
 */

export const MAX_ENCODED = 4096;
export const MAX_DECODED = 8192;

export type DecodeReason = "empty" | "too-large" | "corrupt" | "unsupported" | "invalid";
export type DecodeResult = { ok: true; bouquet: Bouquet } | { ok: false; reason: DecodeReason };

const bodySchema = z.tuple([
  z.literal(1),
  z.number(),
  z.array(z.number()).check(z.maxLength(64)),
  z.array(z.number()).check(z.maxLength(16)),
  z.number(),
  z.number(),
  z.string(),
  z.string(),
  z.string(),
  z.optional(z.number()),
]);

function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (const byte of strToU8(text)) h = Math.imul(h ^ byte, 0x01000193);
  return (h >>> 0).toString(36);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Inflates in small steps and gives up as soon as the output passes the cap. */
function inflateCapped(bytes: Uint8Array, cap: number): Uint8Array | null {
  const parts: Uint8Array[] = [];
  let total = 0;
  const stream = new Inflate((chunk) => {
    parts.push(chunk);
    total += chunk.length;
  });
  const step = 32;
  for (let at = 0; at < bytes.length; at += step) {
    stream.push(bytes.slice(at, at + step), at + step >= bytes.length);
    if (total > cap) return null;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Throws when the bouquet breaks a rule, because that is a bug in the caller. */
export function encode(bouquet: Bouquet): string {
  const b = bouquetSchema.parse(bouquet);
  const stems: number[] = [];
  for (const stem of b.stems) stems.push(stem.f, stem.c);
  const greens: number[] = [];
  for (const green of b.greens) greens.push(GREEN[green]);
  const body = [1, b.seed, stems, greens, b.paper, b.ribbon, b.to, b.from, b.message];
  if (b.resolution !== undefined && b.resolution !== RESOLUTION.normal) body.push(b.resolution);
  const json = JSON.stringify([...body, checksum(JSON.stringify(body))]);
  return toBase64Url(deflateSync(strToU8(json), { level: 9, mem: 8 }));
}

function decodeUnsafe(input: string): DecodeResult {
  // Chat apps often glue the punctuation after a link onto it.
  const payload = input.trim().replace(/^#/, "").replace(/[^A-Za-z0-9_-]+$/, "");
  if (payload === "") return { ok: false, reason: "empty" };
  if (payload.length > MAX_ENCODED) return { ok: false, reason: "too-large" };
  if (/[^A-Za-z0-9_-]/.test(payload)) return { ok: false, reason: "corrupt" };

  const bytes = inflateCapped(fromBase64Url(payload), MAX_DECODED);
  if (bytes === null) return { ok: false, reason: "too-large" };

  const raw: unknown = JSON.parse(strFromU8(bytes));
  if (!Array.isArray(raw)) return { ok: false, reason: "invalid" };
  if (typeof raw[0] === "number" && raw[0] > 1) return { ok: false, reason: "unsupported" };

  const check: unknown = raw.pop();
  const body = bodySchema.safeParse(raw);
  if (!body.success) return { ok: false, reason: "invalid" };
  if (check !== checksum(JSON.stringify(body.data))) return { ok: false, reason: "corrupt" };
  const [v, seed, flat, greenIds, paper, ribbon, to, from, message, resolution] = body.data;
  if (flat.length % 2 !== 0) return { ok: false, reason: "invalid" };

  const stems: { f: number; c: number }[] = [];
  for (let i = 0; i < flat.length; i += 2) stems.push({ f: flat[i], c: flat[i + 1] });
  const greens: (GreenName | undefined)[] = [];
  for (const id of greenIds) greens.push(greenFromId(id));

  const parsed = bouquetSchema.safeParse({ v, seed, stems, greens, paper, ribbon, to, from, message, resolution });
  if (!parsed.success) return { ok: false, reason: "invalid" };
  return { ok: true, bouquet: parsed.data as Bouquet };
}

/** Never throws. Anything unreadable comes back as `{ ok: false, reason }`. */
export function decode(input: string): DecodeResult {
  try {
    return decodeUnsafe(input);
  } catch {
    return { ok: false, reason: "corrupt" };
  }
}
