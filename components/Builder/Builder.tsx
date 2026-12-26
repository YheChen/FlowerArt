"use client";

import Link from "next/link";
import { useEffect, useReducer, useRef } from "react";
import { BouquetCanvas } from "@/components/BouquetCanvas";
import controls from "@/components/controls.module.css";
import { APP_NAME } from "@/lib/app";
import { getRibbon } from "@/lib/bouquet/catalog";
import { editDraft, startDraft, type DraftAction } from "@/lib/bouquet/draft";
import { surprise } from "@/lib/bouquet/presets";
import { loadDraft, randomSeed, saveDraft } from "@/lib/client/storage";
import type { Stage } from "@/lib/engine/stage";
import styles from "./Builder.module.css";
import { FlowersSection } from "./FlowersSection";
import { LetterSection } from "./LetterSection";
import { ResolutionSection } from "./ResolutionSection";
import { ShareSection } from "./ShareSection";
import { WrapSection } from "./WrapSection";

/** Runs only in the browser, because the draft comes from local storage. */
export function Builder() {
  const [draft, dispatch] = useReducer(editDraft, null, () => startDraft(loadDraft()));
  const { bouquet, selected, past } = draft;
  const stage = useRef<Stage | null>(null);
  /** The letter section turned the preview, so it also has to turn it back. */
  const showsLetter = useRef(false);

  const showLetter = (show: boolean) => {
    if (show === showsLetter.current) return;
    showsLetter.current = show;
    stage.current?.turnTo(show ? Math.PI : 0);
  };
  const edit = (action: DraftAction) => {
    if (action.type !== "text" && action.type !== "undo") showLetter(false);
    dispatch(action);
  };

  useEffect(() => saveDraft(bouquet), [bouquet]);

  useEffect(() => {
    const undo = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "z") return;
      // Text fields have an undo of their own.
      if (event.target instanceof HTMLTextAreaElement || (event.target instanceof HTMLInputElement && event.target.type === "text")) return;
      event.preventDefault();
      dispatch({ type: "undo" });
    };
    document.addEventListener("keydown", undo);
    return () => document.removeEventListener("keydown", undo);
  }, []);

  return (
    <main className={styles.page} style={{ "--accent": getRibbon(bouquet.ribbon).accent }}>
      <h1 className="hidden">Make a bouquet</h1>
      <div className={styles.preview}>
        <BouquetCanvas ref={stage} bouquet={bouquet} className={styles.canvas} />
        <div className={styles.toolbar}>
          <Link href="/" className={`${controls.quiet} ${styles.home}`}>
            {APP_NAME}
          </Link>
          <button
            type="button"
            className={controls.quiet}
            onClick={() => edit({ type: "replace", bouquet: surprise(randomSeed(), bouquet) })}
          >
            Surprise me
          </button>
          <button type="button" className={controls.quiet} onClick={() => stage.current?.turnTo(stage.current.camera.yaw + Math.PI)}>
            Turn around
          </button>
          <button type="button" className={controls.quiet} disabled={past.length === 0} onClick={() => edit({ type: "undo" })}>
            Undo
          </button>
        </div>
      </div>
      <div className={styles.panel}>
        <FlowersSection stems={bouquet.stems} selected={selected} edit={edit} />
        <WrapSection paper={bouquet.paper} ribbon={bouquet.ribbon} greens={bouquet.greens} edit={edit} />
        <ResolutionSection resolution={bouquet.resolution} edit={edit} />
        <LetterSection to={bouquet.to} from={bouquet.from} message={bouquet.message} edit={edit} onWriting={showLetter} />
        <ShareSection bouquet={bouquet} />
      </div>
    </main>
  );
}
