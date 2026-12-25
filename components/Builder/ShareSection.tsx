"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import controls from "@/components/controls.module.css";
import { APP_NAME, GIFT_TITLE } from "@/lib/app";
import type { Bouquet } from "@/lib/bouquet/types";
import { bouquetAsPng, bouquetAsText, copyText, longLink, saveFile } from "@/lib/client/share";
import styles from "./Builder.module.css";

const never = () => () => {};

/** Whether the browser has a share sheet. The server cannot know, so it says no. */
function useShareSheet(): boolean {
  return useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);
}

/** A short message that goes away by itself. */
function useStatus(): [string, (text: string) => void] {
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = (text: string) => {
    clearTimeout(timer.current);
    setStatus(text);
    timer.current = setTimeout(() => setStatus(""), 5000);
  };
  return [status, show];
}

function ShareLink({ bouquet }: { bouquet: Bouquet }) {
  const link = useMemo(() => longLink(bouquet), [bouquet]);
  const field = useRef<HTMLInputElement>(null);
  const canShare = useShareSheet();
  const [status, show] = useStatus();

  const copyLink = async () => {
    if (await copyText(link)) {
      show("Link copied.");
    } else {
      field.current?.select();
      show("Copying did not work here. The link is selected, copy it by hand.");
    }
  };
  const openSheet = async () => {
    try {
      await navigator.share({ title: GIFT_TITLE, url: link });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) show("Sharing did not work. Copy the link instead.");
    }
  };
  const copyFlowers = async () => {
    const copied = await copyText(await bouquetAsText(bouquet));
    show(copied ? "Copied. It looks right where every character has the same width." : "Copying did not work here.");
  };
  const savePicture = async () => {
    try {
      saveFile(await bouquetAsPng(bouquet), `${APP_NAME}.png`);
      show("Picture saved.");
    } catch {
      show("The picture could not be made.");
    }
  };

  return (
    <>
      <div className={styles.link}>
        <input
          ref={field}
          className={controls.field}
          type="text"
          readOnly
          value={link}
          aria-label="Link to the bouquet"
          onFocus={(event) => event.target.select()}
        />
        <button type="button" className={controls.primary} onClick={copyLink}>
          Copy link
        </button>
      </div>
      <p role="status" className={styles.status}>
        {status}
      </p>
      <div className={styles.actions}>
        {canShare && (
          <button type="button" className={controls.button} onClick={openSheet}>
            Share
          </button>
        )}
        <a className={`${controls.button} ${styles.wide}`} href={link} target="_blank" rel="noopener">
          Preview as recipient
        </a>
        <button type="button" className={controls.button} onClick={copyFlowers}>
          Copy as text
        </button>
        <button type="button" className={controls.button} onClick={savePicture}>
          Download PNG
        </button>
      </div>
      <p className={styles.note}>The flowers and the letter are written into the link itself. Nothing is stored anywhere else.</p>
    </>
  );
}

export function ShareSection({ bouquet }: { bouquet: Bouquet }) {
  return (
    <section className={styles.section} aria-labelledby="share">
      <h2 id="share" className={styles.heading}>
        Share
      </h2>
      {bouquet.stems.length === 0 ? <p className={styles.note}>Add a flower first.</p> : <ShareLink bouquet={bouquet} />}
    </section>
  );
}
