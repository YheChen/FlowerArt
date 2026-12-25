import { GREENS, PAPERS, RIBBONS } from "@/lib/bouquet/catalog";
import type { DraftAction } from "@/lib/bouquet/draft";
import type { Bouquet } from "@/lib/bouquet/types";
import styles from "./Builder.module.css";
import { Swatches } from "./Swatches";

type Props = Pick<Bouquet, "paper" | "ribbon" | "greens"> & { edit(action: DraftAction): void };

export function WrapSection({ paper, ribbon, greens, edit }: Props) {
  return (
    <section className={styles.section} aria-labelledby="wrap">
      <h2 id="wrap" className={styles.heading}>
        Wrap
      </h2>
      <Swatches named legend="Paper" name="paper" options={PAPERS} value={paper} onChange={(id) => edit({ type: "paper", paper: id })} />
      <Swatches named legend="Ribbon" name="ribbon" options={RIBBONS} value={ribbon} onChange={(id) => edit({ type: "ribbon", ribbon: id })} />
      <fieldset>
        <legend className={styles.legend}>Greens</legend>
        <div className={styles.greens}>
          {GREENS.map(({ key, name }) => (
            <label key={key} className={styles.green}>
              <input
                type="checkbox"
                checked={greens.includes(key)}
                onChange={(event) => edit({ type: "green", green: key, on: event.target.checked })}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
