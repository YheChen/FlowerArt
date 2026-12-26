import * as z from "zod/mini";
import { isColorId, isFlowerId, isPaperId, isResolutionId, isRibbonId } from "./catalog";
import { countNewlines, hasUnsafeText, textLength } from "./text";
import { LIMITS, type Bouquet } from "./types";

// zod/mini has the same checks as zod without its translations, which would be a third of the page.

const flowerId = z.int().check(z.refine(isFlowerId, "unknown flower"));
const colorId = z.int().check(z.refine(isColorId, "unknown color"));
const paperId = z.int().check(z.refine(isPaperId, "unknown paper"));
const ribbonId = z.int().check(z.refine(isRibbonId, "unknown ribbon"));
const resolutionId = z.int().check(z.refine(isResolutionId, "unknown resolution"));

const plainText = (max: number) =>
  z.string().check(
    z.refine((s) => textLength(s) <= max, `longer than ${max} characters`),
    z.refine((s) => !hasUnsafeText(s), "contains control characters"),
  );

const name = plainText(LIMITS.name).check(z.refine((s) => !s.includes("\n"), "contains a line break"));

const stem = z.strictObject({ f: flowerId, c: colorId });

export const bouquetSchema = z.strictObject({
  v: z.literal(1),
  seed: z.int().check(z.minimum(0), z.maximum(0xffffffff)),
  stems: z.array(stem).check(z.minLength(LIMITS.minStems), z.maxLength(LIMITS.maxStems)),
  greens: z.array(z.enum(["eucalyptus", "fern", "babysbreath"])).check(
    z.maxLength(3),
    z.refine((list) => new Set(list).size === list.length, "repeated greens"),
  ),
  paper: paperId,
  ribbon: ribbonId,
  to: name,
  from: name,
  message: plainText(LIMITS.message).check(z.refine((s) => countNewlines(s) <= LIMITS.newlines, "too many line breaks")),
  resolution: z.optional(resolutionId),
});

/** A bouquet that somebody is still working on. It may have no flowers yet. */
export const draftSchema = z.extend(bouquetSchema, { stems: z.array(stem).check(z.maxLength(LIMITS.maxStems)) });

export function isBouquet(value: unknown): value is Bouquet {
  return bouquetSchema.safeParse(value).success;
}

export function isDraft(value: unknown): value is Bouquet {
  return draftSchema.safeParse(value).success;
}
