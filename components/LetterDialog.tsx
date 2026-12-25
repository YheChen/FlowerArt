"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import type { Bouquet } from "@/lib/bouquet/types";
import controls from "./controls.module.css";
import styles from "./LetterDialog.module.css";

type Props = { letter: Pick<Bouquet, "to" | "from" | "message">; open: boolean; onClose(): void };

/** The letter as ordinary text, for screen readers and for everybody who does not find the back. */
export function LetterDialog({ letter, open, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { to, from, message } = letter;

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  // The dialog has no padding of its own, so a press on the dialog itself is one beside the letter.
  const closeOutside = (event: MouseEvent) => {
    if (event.target === dialog.current) onClose();
  };

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="The letter" onClose={onClose} onClick={closeOutside}>
      <div className={styles.letter}>
        {to.trim() !== "" && <p dir="auto">To {to}</p>}
        {message.trim() !== "" && (
          <p className={styles.message} dir="auto">
            {message}
          </p>
        )}
        {from.trim() !== "" && (
          <p className={styles.from} dir="auto">
            From {from}
          </p>
        )}
        <button type="button" className={`${controls.button} ${styles.close}`} onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
