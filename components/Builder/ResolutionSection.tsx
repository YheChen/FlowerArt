import { ResolutionSlider } from "@/components/ResolutionSlider";
import type { DraftAction } from "@/lib/bouquet/draft";
import type { Bouquet } from "@/lib/bouquet/types";
import styles from "./Builder.module.css";

type Props = Pick<Bouquet, "resolution"> & { edit(action: DraftAction): void };

export function ResolutionSection({ resolution, edit }: Props) {
  return (
    <section className={styles.section} aria-labelledby="resolution">
      <h2 id="resolution" className={styles.heading}>
        Resolution
      </h2>
      <p className={styles.note}>High shows more of every flower. Low looks more like text. The bouquet arrives the way it looks here.</p>
      <div className={styles.scale}>
        <span aria-hidden="true">Low</span>
        <ResolutionSlider aria-labelledby="resolution" value={resolution} onChange={(id) => edit({ type: "resolution", resolution: id })} />
        <span aria-hidden="true">High</span>
      </div>
    </section>
  );
}
