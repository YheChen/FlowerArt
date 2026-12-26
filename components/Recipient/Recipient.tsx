"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BouquetCanvas } from "@/components/BouquetCanvas";
import { LetterDialog } from "@/components/LetterDialog";
import { ResolutionSlider } from "@/components/ResolutionSlider";
import { useInsets } from "@/components/useInsets";
import controls from "@/components/controls.module.css";
import screen from "@/components/screen.module.css";
import { getRibbon } from "@/lib/bouquet/catalog";
import { describeBouquet } from "@/lib/bouquet/describe";
import type { Bouquet } from "@/lib/bouquet/types";
import type { Stage } from "@/lib/engine/stage";
import type { Phase } from "@/lib/engine/unwrap";

/** What the person who gets the flowers sees: a parcel to open, then the bouquet and its letter. */
export function Recipient({ bouquet }: { bouquet: Bouquet }) {
  const stage = useRef<Stage | null>(null);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>("closed");
  const [backSeen, setBackSeen] = useState(false);
  const [reading, setReading] = useState(false);
  const [resolution, setResolution] = useState(bouquet.resolution);
  const { topRef, bottomRef, insets } = useInsets();

  const to = bouquet.to.trim();
  const hasLetter = to !== "" || bouquet.from.trim() !== "" || bouquet.message.trim() !== "";
  const flowers = `${describeBouquet(bouquet)}.`;

  // The button that was pressed is gone now. The arrow keys should turn the bouquet right away.
  useEffect(() => {
    if (phase === "open" && document.activeElement === document.body) stage.current?.canvas.focus({ preventScroll: true });
  }, [phase]);

  return (
    <main className={screen.page} style={{ "--accent": getRibbon(bouquet.ribbon).accent }}>
      <header ref={topRef} className={screen.top}>
        <h1 className={screen.title} dir="auto">
          For {to || "you"}
        </h1>
      </header>

      <BouquetCanvas
        ref={stage}
        bouquet={bouquet}
        resolution={resolution}
        wrapped
        insets={insets}
        className={screen.canvas}
        label={phase === "open" ? `${flowers} The left and right arrow keys turn it.` : "A closed parcel"}
        onReady={() => setReady(true)}
        onPhase={setPhase}
        onBackSeen={() => setBackSeen(true)}
      />

      <footer ref={bottomRef} className={screen.bottom}>
        {phase === "open" && !backSeen && (
          <p className={screen.text}>Drag to turn it around.{hasLetter && " There is something on the back."}</p>
        )}
        {phase === "open" && backSeen && (
          <label className={screen.resolution}>
            Resolution
            <ResolutionSlider value={resolution} onChange={setResolution} />
          </label>
        )}
        <div className={screen.buttons}>
          {phase === "closed" && (
            // Comes together with the parcel, but keeps its place from the start so that nothing moves.
            <button
              type="button"
              className={controls.primary}
              style={{ visibility: ready ? undefined : "hidden" }}
              onClick={() => stage.current?.unwrap()}
            >
              Tap to unwrap
            </button>
          )}
          {phase === "opening" && (
            <button type="button" className={controls.quiet} onClick={() => stage.current?.skip()}>
              Skip
            </button>
          )}
          {phase === "open" && (
            <>
              {hasLetter && (
                <button type="button" className={controls.button} onClick={() => setReading(true)}>
                  Read the letter
                </button>
              )}
              <button type="button" className={controls.button} onClick={() => stage.current?.replay()}>
                Replay
              </button>
              <Link href="/make" className={controls.quiet}>
                Make a bouquet
              </Link>
            </>
          )}
        </div>
      </footer>

      <p role="status" className="hidden">
        {phase === "open" && `The parcel is open. ${flowers}${hasLetter ? " There is a letter on the back." : ""}`}
      </p>
      <LetterDialog letter={bouquet} open={reading} onClose={() => setReading(false)} />
    </main>
  );
}
