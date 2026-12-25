"use client";

import { useMemo } from "react";
import { Notice } from "@/components/Notice";
import { useInBrowser } from "@/components/useInBrowser";
import { decode, type DecodeReason } from "@/lib/bouquet/codec";
import { Recipient } from "./Recipient";

/** Explains why a link did not work, in words that help the person who has it. */
function BrokenLink({ reason }: { reason: DecodeReason }) {
  if (reason === "empty") {
    return <Notice title="There is no bouquet in this link">Its last part is missing. Ask for the link again and copy all of it.</Notice>;
  }
  if (reason === "unsupported") {
    return <Notice title="This bouquet is newer than this page">Reload the page and try again.</Notice>;
  }
  return <Notice title="This bouquet did not arrive">The link is damaged or was cut short. Ask for it again and copy all of it.</Notice>;
}

/** Opens an encoded bouquet. Only the browser does this, so the source of the page never spells out the letter. */
export function Gift({ payload }: { payload: string }) {
  const inBrowser = useInBrowser();
  const result = useMemo(() => (inBrowser ? decode(payload) : null), [inBrowser, payload]);
  if (!result) return null;
  if (!result.ok) return <BrokenLink reason={result.reason} />;
  return <Recipient bouquet={result.bouquet} />;
}
