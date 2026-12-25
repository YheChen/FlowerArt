"use client";

import { useEffect, useRef } from "react";
import { describeBouquet } from "@/lib/bouquet/describe";
import type { Bouquet } from "@/lib/bouquet/types";
import { buildBouquet } from "@/lib/engine/bouquet";
import { Stage } from "@/lib/engine/stage";
import styles from "./BouquetCanvas.module.css";

type Props = {
  bouquet: Bouquet;
  /** Slow rotation in radians per second, until somebody takes over. */
  spin?: number;
  className?: string;
};

/** Thin wrapper around the engine. It creates a stage on mount and frees it on unmount. */
export function BouquetCanvas({ bouquet, spin = 0, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const created = new Stage(box.current, { font: "'Plex Mono'", spin });
    created.canvas.setAttribute("role", "img");
    stage.current = created;
    return () => {
      stage.current = null;
      created.dispose();
    };
  }, [spin]);

  useEffect(() => {
    if (!stage.current) return;
    stage.current.canvas.setAttribute("aria-label", describeBouquet(bouquet));
    stage.current.setScene({
      mesh: buildBouquet(bouquet.stems, bouquet.seed),
      box: { width: 3.6, height: 4.6 },
      centerY: -0.4,
    });
  }, [bouquet, spin]);

  return <div ref={box} className={`${styles.box} ${className ?? ""}`} />;
}
