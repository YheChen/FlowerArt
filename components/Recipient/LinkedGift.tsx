"use client";

import { useSyncExternalStore } from "react";
import { Gift } from "./Gift";

function watchHash(changed: () => void): () => void {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

/** Opens the bouquet that is written behind the "#" of the address. That part never leaves the browser. */
export function LinkedGift() {
  const hash = useSyncExternalStore<string | null>(watchHash, () => window.location.hash, () => null);
  return hash === null ? null : <Gift key={hash} payload={hash} />;
}
