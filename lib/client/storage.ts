import { emptyBouquet } from "@/lib/bouquet/draft";
import { isDraft } from "@/lib/bouquet/schema";
import type { Bouquet } from "@/lib/bouquet/types";

const KEY = "bouquet-draft";

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

/** The bouquet from the last visit, or an empty one. */
export function loadDraft(): Bouquet {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (isDraft(saved)) return saved;
  } catch {
    // Blocked storage or a damaged entry. Starting fresh is all that is left.
  }
  return emptyBouquet(randomSeed());
}

export function saveDraft(bouquet: Bouquet): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(bouquet));
  } catch {
    // Storage can be full or switched off. The draft then lives as long as the page.
  }
}
