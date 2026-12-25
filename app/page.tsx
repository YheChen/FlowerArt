import { BouquetCanvas } from "@/components/BouquetCanvas";
import { APP_NAME } from "@/lib/app";
import { COLOR, FLOWER, PAPER, RIBBON } from "@/lib/bouquet/ids";
import type { Bouquet } from "@/lib/bouquet/types";
import styles from "./page.module.css";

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
  greens: [],
  paper: PAPER.kraft,
  ribbon: RIBBON.crimson,
  to: "",
  from: "",
  message: "",
};

export default function HomePage() {
  return (
    <main className={styles.page}>
      <BouquetCanvas bouquet={SAMPLE} spin={0.25} className={styles.canvas} />
      <h1 className={styles.title}>{APP_NAME}</h1>
    </main>
  );
}
