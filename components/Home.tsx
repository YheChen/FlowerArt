"use client";

import Link from "next/link";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/app";
import { COLOR, FLOWER, PAPER, RIBBON } from "@/lib/bouquet/ids";
import type { Bouquet } from "@/lib/bouquet/types";
import { BouquetCanvas } from "./BouquetCanvas";
import controls from "./controls.module.css";
import screen from "./screen.module.css";
import { useInsets } from "./useInsets";

const SAMPLE: Bouquet = {
  v: 1,
  seed: 7,
  stems: [
    { f: FLOWER.peony, c: COLOR.blush },
    { f: FLOWER.rose, c: COLOR.red },
    { f: FLOWER.lily, c: COLOR.pink },
    { f: FLOWER.tulip, c: COLOR.coral },
    { f: FLOWER.peony, c: COLOR.white },
    { f: FLOWER.rose, c: COLOR.blush },
    { f: FLOWER.tulip, c: COLOR.purple },
    { f: FLOWER.daisy, c: COLOR.white },
    { f: FLOWER.lily, c: COLOR.white },
    { f: FLOWER.rose, c: COLOR.coral },
    { f: FLOWER.sunflower, c: COLOR.yellow },
    { f: FLOWER.peony, c: COLOR.pink },
  ],
  greens: ["eucalyptus", "babysbreath"],
  paper: PAPER.kraft,
  ribbon: RIBBON.crimson,
  to: "you",
  from: "",
  message: "Flowers do not have to wait for a reason.",
};

/** Radians per second. A full turn takes 25 seconds. */
const SPIN = 0.25;

export function Home() {
  const { topRef, bottomRef, insets } = useInsets();
  return (
    <main className={screen.page}>
      <header ref={topRef} className={screen.top}>
        <h1 className={screen.title}>{APP_NAME}</h1>
      </header>
      <BouquetCanvas bouquet={SAMPLE} spin={SPIN} insets={insets} className={screen.canvas} />
      <footer ref={bottomRef} className={screen.bottom}>
        <p className={screen.text}>{APP_DESCRIPTION}</p>
        <div className={screen.buttons}>
          <Link href="/make" className={controls.primary}>
            Make a bouquet
          </Link>
        </div>
      </footer>
    </main>
  );
}
