"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { getResolution } from "@/lib/bouquet/catalog";
import { describeBouquet } from "@/lib/bouquet/describe";
import type { Bouquet, ResolutionId } from "@/lib/bouquet/types";
import { FONT } from "@/lib/client/kit";
import { buildBouquet } from "@/lib/engine/bouquet";
import type { MeshData } from "@/lib/engine/mesh";
import { withLetter } from "@/lib/engine/scene";
import { Stage, type Insets } from "@/lib/engine/stage";
import type { Phase } from "@/lib/engine/unwrap";
import styles from "./BouquetCanvas.module.css";

type Props = {
  bouquet: Bouquet;
  /** Takes the place of the resolution that the bouquet came with. */
  resolution?: ResolutionId;
  /** Hides the flowers in a closed parcel until somebody opens it. */
  wrapped?: boolean;
  /** Slow rotation in radians per second, until somebody takes over. */
  spin?: number;
  /** Strips at the top and bottom that something else covers, in CSS pixels. */
  insets?: Insets;
  /** What a screen reader says. Normally a description of the flowers. */
  label?: string;
  className?: string;
  /** Receives the engine, for buttons that turn or open the bouquet. */
  ref?: Ref<Stage | null>;
  /** The first picture is there. It needs the font, which can arrive later than the page. */
  onReady?(): void;
  onPhase?(phase: Phase): void;
  onBackSeen?(): void;
};

/** Everything except the letter. While it stays the same, the flowers do not have to be built again. */
function flowersKey({ seed, stems, greens, paper, ribbon }: Bouquet): string {
  return JSON.stringify([seed, stems, greens, paper, ribbon]);
}

/** Thin wrapper around the engine. It creates a stage on mount and frees it on unmount. */
export function BouquetCanvas(props: Props) {
  const { bouquet, resolution = bouquet.resolution, wrapped = false, spin = 0, insets, label, className, ref } = props;
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const flowers = useRef<{ key: string; mesh: MeshData } | null>(null);

  const becomeReady = useEffectEvent(() => props.onReady?.());
  const changePhase = useEffectEvent((phase: Phase) => props.onPhase?.(phase));
  const seeBack = useEffectEvent(() => props.onBackSeen?.());

  // A layout effect, so the stage exists before the effects of the page around it run.
  useLayoutEffect(() => {
    if (!box.current) return;
    const created = new Stage(box.current, {
      font: FONT,
      spin,
      onReady: () => becomeReady(),
      onPhase: (phase) => changePhase(phase),
      onBackSeen: () => seeBack(),
    });
    created.canvas.setAttribute("role", "img");
    stage.current = created;
    return () => {
      stage.current = null;
      created.dispose();
    };
  }, [spin]);

  useImperativeHandle<Stage | null, Stage | null>(ref, () => stage.current);

  useEffect(() => {
    if (insets) stage.current?.setInsets(insets);
  }, [insets, spin]);

  useEffect(() => {
    stage.current?.setResolution(getResolution(resolution).steps);
  }, [resolution, spin]);

  useEffect(() => {
    const key = flowersKey(bouquet);
    if (flowers.current?.key !== key) flowers.current = { key, mesh: buildBouquet(bouquet) };
    stage.current?.setScene(withLetter(flowers.current.mesh, bouquet));
    if (wrapped) stage.current?.wrap(bouquet);
  }, [bouquet, wrapped, spin]);

  useEffect(() => {
    stage.current?.canvas.setAttribute("aria-label", label ?? describeBouquet(bouquet));
  }, [bouquet, label, spin]);

  return <div ref={box} className={`${styles.box} ${className ?? ""}`} />;
}
