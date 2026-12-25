"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Notice } from "@/components/Notice";
import { decode, type DecodeReason } from "@/lib/bouquet/codec";
import { Recipient } from "./Recipient";

function watchHash(changed: () => void): () => void {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

/** Explains why a link did not work, in words that help the person who has it. */
export function BrokenLink({ reason }: { reason: DecodeReason }) {
  if (reason === "empty") {
    return <Notice title="There is no bouquet in this link">Its last part is missing. Ask for the link again and copy all of it.</Notice>;
  }
  if (reason === "unsupported") {
    return <Notice title="This bouquet is newer than this page">Reload the page and try again.</Notice>;
  }
  return <Notice title="This bouquet did not arrive">The link is damaged or was cut short. Ask for it again and copy all of it.</Notice>;
}

/** Opens the bouquet that is written behind the "#" of the address. It never leaves the browser. */
export function LinkedBouquet() {
  const hash = useSyncExternalStore<string | null>(watchHash, () => window.location.hash, () => null);
  const result = useMemo(() => (hash === null ? null : decode(hash)), [hash]);

  // The server never sees the link, so its version of the page is empty.
  if (!result) return null;
  if (!result.ok) return <BrokenLink reason={result.reason} />;
  return <Recipient key={hash} bouquet={result.bouquet} />;
}
