import { deflateSync, inflateSync, strToU8 } from "fflate";
import { describe, expect, test } from "vitest";
import { MAX_DECODED, MAX_ENCODED, decode, encode } from "@/lib/bouquet/codec";
import { COLOR, FLOWER, PAPER, RESOLUTION, RIBBON } from "@/lib/bouquet/ids";
import type { Bouquet } from "@/lib/bouquet/types";
import { randomBouquet, testRng } from "./random-bouquet";

const sample: Bouquet = {
  v: 1,
  seed: 4294967295,
  stems: [
    { f: FLOWER.rose, c: COLOR.red },
    { f: FLOWER.lily, c: COLOR.white },
  ],
  greens: ["fern", "babysbreath"],
  paper: PAPER.kraft,
  ribbon: RIBBON.crimson,
  to: "Amy",
  from: "A friend",
  message: "Every one of these is made of letters.\n\nHappy birthday.",
};

const pack = (value: unknown) =>
  Buffer.from(deflateSync(strToU8(typeof value === "string" ? value : JSON.stringify(value)))).toString("base64url");

/** The same hash as in the codec, to forge links that only break one rule. */
function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (const byte of strToU8(text)) h = Math.imul(h ^ byte, 0x01000193);
  return (h >>> 0).toString(36);
}

describe("round trip", () => {
  test("1,000 random bouquets survive", () => {
    const next = testRng(20261224);
    let longest = 0;
    const fine = [undefined, RESOLUTION.lowest, RESOLUTION.low, RESOLUTION.high, RESOLUTION.higher, RESOLUTION.highest];
    for (let i = 0; i < 1000; i++) {
      const bouquet: Bouquet = { ...randomBouquet(next), resolution: fine[i % fine.length] };
      const payload = encode(bouquet);
      longest = Math.max(longest, payload.length);
      expect(payload).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decode(payload)).toEqual({ ok: true, bouquet });
    }
    expect(longest).toBeLessThan(MAX_ENCODED);
  });

  test("the largest message that hardly compresses still fits", () => {
    const next = testRng(7);
    let message = "";
    for (let i = 0; i < 280; i++) message += String.fromCodePoint(0x20000 + Math.floor(next() * 40000));
    const bouquet = { ...sample, message };
    const payload = encode(bouquet);
    expect(payload.length).toBeLessThan(MAX_ENCODED);
    expect(decode(payload)).toEqual({ ok: true, bouquet });
  });

  test("a leading hash and trailing punctuation are ignored", () => {
    const payload = encode(sample);
    expect(decode(`#${payload}`)).toEqual({ ok: true, bouquet: sample });
    expect(decode(`${payload}).`)).toEqual({ ok: true, bouquet: sample });
  });

  test("an old link still opens", () => {
    // A link made by the first version. If this test fails, shared links are broken.
    const old = "HcvBCsMgEATQX1k8LwGtbfDYQ6H_kHiwuCFbGhNUCvv3WXIZ5g3MZNG74MNjdOGOKjWOESeHt6iwaJ6bGE1YKlPJWl9_qgJ7IdgX6Cs1Am6wpXwNP-qdahvmMpd3Og6BD9e-5iSDfi2L_3Iz8QQ";
    expect(decode(old)).toEqual({ ok: true, bouquet: sample });
  });

  test("a normal resolution is not written into the link, so it looks like the ones from before", () => {
    const payload = encode(sample);
    expect(encode({ ...sample, resolution: RESOLUTION.normal })).toBe(payload);
    const written = JSON.parse(Buffer.from(inflateSync(Buffer.from(payload, "base64url"))).toString()) as unknown[];
    expect(written).toHaveLength(10);
    expect(written.slice(6, 9)).toEqual([sample.to, sample.from, sample.message]);
  });

  test("an unknown resolution is refused, even with a matching checksum", () => {
    const fine = encode({ ...sample, resolution: RESOLUTION.highest });
    const parts = JSON.parse(Buffer.from(inflateSync(Buffer.from(fine, "base64url"))).toString()) as unknown[];
    expect(parts).toHaveLength(11);
    expect(decode(pack(parts))).toEqual({ ok: true, bouquet: { ...sample, resolution: RESOLUTION.highest } });
    for (const resolution of [0, 7, 2.5, -1, "5", null]) {
      const body = [...parts.slice(0, 9), resolution];
      expect(decode(pack([...body, checksum(JSON.stringify(body))]))).toEqual({ ok: false, reason: "invalid" });
    }
  });
});

describe("damaged input fails cleanly", () => {
  test("every truncation", () => {
    const payload = encode(sample);
    for (let i = 0; i < payload.length - 1; i++) expect(decode(payload.slice(0, i)).ok).toBe(false);
  });

  test("every single character change is noticed", () => {
    const payload = encode(sample);
    for (let i = 0; i < payload.length; i++) {
      const swapped = payload[i] === "A" ? "B" : "A";
      const result = decode(payload.slice(0, i) + swapped + payload.slice(i + 1));
      // The very last character can carry unused bits, in which case the data is unchanged.
      if (result.ok) expect(result.bouquet).toEqual(sample);
    }
  });

  test("random noise", () => {
    const next = testRng(99);
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    for (let i = 0; i < 2000; i++) {
      let noise = "";
      const length = Math.floor(next() * 200);
      for (let k = 0; k < length; k++) noise += alphabet[Math.floor(next() * 64)];
      expect(decode(noise).ok).toBe(false);
    }
  });

  test("empty, foreign and non-text input", () => {
    expect(decode("")).toEqual({ ok: false, reason: "empty" });
    expect(decode("#")).toEqual({ ok: false, reason: "empty" });
    expect(decode("héllo wörld").ok).toBe(false);
    expect(decode("%%%").ok).toBe(false);
    expect(decode(undefined as unknown as string).ok).toBe(false);
  });

  test("oversized input is refused before any work", () => {
    expect(decode("A".repeat(MAX_ENCODED + 1))).toEqual({ ok: false, reason: "too-large" });
  });

  test("a compression bomb stops at the cap", () => {
    const bomb = pack("a".repeat(2_000_000));
    expect(bomb.length).toBeLessThan(MAX_ENCODED);
    expect(decode(bomb)).toEqual({ ok: false, reason: "too-large" });
    expect(decode(pack("a".repeat(MAX_DECODED + 1)))).toEqual({ ok: false, reason: "too-large" });
  });

  test("a newer version is reported as such", () => {
    expect(decode(pack([2, "whatever"]))).toEqual({ ok: false, reason: "unsupported" });
  });

  test("well formed data that breaks a rule", () => {
    for (const value of [null, 5, "text", {}, [], [1], [1, 2, 3]]) expect(decode(pack(value)).ok).toBe(false);
  });
});

test("encode refuses a bouquet that breaks a rule", () => {
  expect(() => encode({ ...sample, stems: [] })).toThrow();
  expect(() => encode({ ...sample, message: "a".repeat(281) })).toThrow();
  expect(() => encode({ ...sample, message: "\n".repeat(9) })).toThrow();
  expect(() => encode({ ...sample, to: "a\nb" })).toThrow();
  expect(() => encode({ ...sample, resolution: 7 as never })).toThrow();
  expect(() => encode({ ...sample, stems: [{ f: 99 as never, c: COLOR.red }] })).toThrow();
});
