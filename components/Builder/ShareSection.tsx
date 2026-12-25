"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import controls from "@/components/controls.module.css";
import { APP_NAME, GIFT_TITLE } from "@/lib/app";
import type { Bouquet } from "@/lib/bouquet/types";
import { bouquetAsPng, bouquetAsText, canShorten, copyText, longLink, saveFile, shortLink } from "@/lib/client/share";
import styles from "./Builder.module.css";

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

function ShareLink({ bouquet, shortLinks }: { bouquet: Bouquet; shortLinks: boolean }) {
  const long = useMemo(() => longLink(bouquet), [bouquet]);
  // Remembers which bouquet it stands for. After any change, the long link is back.
  const [short, setShort] = useState<{ for: string; link: string } | null>(null);
  const [storing, setStoring] = useState(false);
  const isShort = short?.for === long;
  const link = isShort ? short.link : long;
  const field = useRef<HTMLInputElement>(null);
  const [status, show] = useStatus();

  const shorten = async () => {
    setStoring(true);
    const result = await shortLink(bouquet);
    setStoring(false);
    if (result.ok) {
      setShort({ for: long, link: result.link });
      show("Here is the short link.");
      field.current?.focus();
    } else if (result.reason === "limit") {
      show("That was the last short link for this hour. The long link works just as well.");
    } else {
      show("The short link could not be made. The long link works just as well.");
    }
  };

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
      <p className={styles.note}>
        {isShort
          ? "This short link stores the flowers and the letter on the server."
          : `The flowers and the letter are written into the link itself. ${
              shortLinks ? "A short link stores them on the server instead." : "Nothing is stored on a server."
            }`}
      </p>
      <div className={styles.actions}>
        {typeof navigator.share === "function" && (
          <button type="button" className={controls.button} onClick={openSheet}>
            Share
          </button>
        )}
        {shortLinks && !isShort && (
          <button type="button" className={controls.button} disabled={storing} onClick={shorten}>
            Make a short link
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
    </>
  );
}

export function ShareSection({ bouquet }: { bouquet: Bouquet }) {
  const [shortLinks, setShortLinks] = useState(false);
  useEffect(() => {
    let gone = false;
    void canShorten().then((available) => {
      if (!gone) setShortLinks(available);
    });
    return () => {
      gone = true;
    };
  }, []);

  return (
    <section className={styles.section} aria-labelledby="share">
      <h2 id="share" className={styles.heading}>
        Share
      </h2>
      {bouquet.stems.length === 0 ? <p className={styles.note}>Add a flower first.</p> : <ShareLink bouquet={bouquet} shortLinks={shortLinks} />}
    </section>
  );
}
