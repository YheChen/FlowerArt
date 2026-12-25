import { z } from "zod";
import { isColorId, isFlowerId, isPaperId, isRibbonId } from "./catalog";
import { countNewlines, hasUnsafeText, textLength } from "./text";
import { LIMITS, type Bouquet } from "./types";

const flowerId = z.int().refine(isFlowerId, "unknown flower");
const colorId = z.int().refine(isColorId, "unknown color");
const paperId = z.int().refine(isPaperId, "unknown paper");
const ribbonId = z.int().refine(isRibbonId, "unknown ribbon");

const plainText = (max: number) =>
  z
    .string()
    .refine((s) => textLength(s) <= max, `longer than ${max} characters`)
    .refine((s) => !hasUnsafeText(s), "contains control characters");

const stems = z.array(z.strictObject({ f: flowerId, c: colorId })).max(LIMITS.maxStems);

const name = plainText(LIMITS.name).refine((s) => !s.includes("\n"), "contains a line break");

export const bouquetSchema = z.strictObject({
  v: z.literal(1),
  seed: z.int().min(0).max(0xffffffff),
  stems: stems.min(LIMITS.minStems),
  greens: z
    .array(z.enum(["eucalyptus", "fern", "babysbreath"]))
    .max(3)
    .refine((list) => new Set(list).size === list.length, "repeated greens"),
  paper: paperId,
  ribbon: ribbonId,
  to: name,
  from: name,
  message: plainText(LIMITS.message).refine((s) => countNewlines(s) <= LIMITS.newlines, "too many line breaks"),
});

/** A bouquet that somebody is still working on. It may have no flowers yet. */
export const draftSchema = bouquetSchema.extend({ stems });

export function isBouquet(value: unknown): value is Bouquet {
  return bouquetSchema.safeParse(value).success;
}

export function isDraft(value: unknown): value is Bouquet {
  return draftSchema.safeParse(value).success;
}
