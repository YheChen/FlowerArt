import { FlowerPicture } from "@/components/FlowerPicture";
import controls from "@/components/controls.module.css";
import { FLOWERS, getColor, getFlower } from "@/lib/bouquet/catalog";
import { describeStem } from "@/lib/bouquet/describe";
import type { DraftAction } from "@/lib/bouquet/draft";
import { LIMITS, type FlowerId, type Stem } from "@/lib/bouquet/types";
import styles from "./Builder.module.css";
import { Swatches } from "./Swatches";

type Props = { stems: Stem[]; selected: number; edit(action: DraftAction): void };

function countOf(stems: Stem[], flower: FlowerId): number {
  let count = 0;
  for (const stem of stems) if (stem.f === flower) count++;
  return count;
}

/** Recolor, swap, move or remove one flower. */
function StemEditor({ stems, selected, edit }: Props) {
  const stem = stems[selected];
  return (
    <div className={styles.editor}>
      <p className={styles.current} aria-live="polite">
        <span>{describeStem(stem)}</span>, {selected + 1} of {stems.length}
      </p>
      <Swatches
        legend="Color"
        name="color"
        options={getFlower(stem.f).colors.map(getColor)}
        look={getColor}
        value={stem.c}
        onChange={(color) => edit({ type: "recolor", color })}
        onOpen={() => edit({ type: "settle" })}
      />
      <div className={styles.actions}>
        <label className={styles.swap}>
          <span className="hidden">Swap for</span>
          <select
            className={controls.field}
            value={stem.f}
            onChange={(event) => edit({ type: "swap", flower: Number(event.target.value) as FlowerId })}
          >
            {FLOWERS.map((flower) => (
              <option key={flower.id} value={flower.id}>
                {flower.short ?? flower.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={controls.button} disabled={selected === 0} onClick={() => edit({ type: "move", by: -1 })}>
          Move left
        </button>
        <button
          type="button"
          className={controls.button}
          disabled={selected === stems.length - 1}
          onClick={() => edit({ type: "move", by: 1 })}
        >
          Move right
        </button>
        <button type="button" className={controls.button} onClick={() => edit({ type: "remove" })}>
          Remove
        </button>
      </div>
    </div>
  );
}

export function FlowersSection({ stems, selected, edit }: Props) {
  const full = stems.length >= LIMITS.maxStems;
  return (
    <section className={styles.section} aria-labelledby="flowers">
      <h2 id="flowers" className={styles.heading}>
        Flowers
      </h2>
      <p className={styles.note}>{full ? "The bouquet is full. Remove a flower to add another." : "Tap a flower to add it."}</p>
      <ul className={styles.flowers}>
        {FLOWERS.map((flower) => {
          const count = countOf(stems, flower.id);
          return (
            <li key={flower.id}>
              <button type="button" className={styles.flower} disabled={full} onClick={() => edit({ type: "add", flower: flower.id })}>
                <FlowerPicture flower={flower.id} color={flower.defaultColor} />
                <span>
                  <span className="hidden">Add </span>
                  {flower.short ?? flower.name}
                </span>
                {count > 0 && (
                  <span className={styles.count}>
                    <span className="hidden">, </span>
                    {count}
                    <span className="hidden"> in the bouquet</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <fieldset className={styles.strip}>
        <legend className={styles.legend}>
          Your bouquet, {stems.length} of {LIMITS.maxStems}
        </legend>
        {stems.length === 0 && <p>No flowers yet.</p>}
        <div className={styles.stems}>
          {stems.map((stem, i) => (
            <label key={i} className={styles.stem}>
              <input
                type="radio"
                name="stem"
                className="hidden"
                checked={i === selected}
                onChange={() => edit({ type: "select", index: i })}
              />
              <FlowerPicture flower={stem.f} color={stem.c} />
              <span className="hidden">
                {describeStem(stem)}, {i + 1}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {stems[selected] && <StemEditor stems={stems} selected={selected} edit={edit} />}
      {stems.length > 1 && (
        <p className={styles.note}>The first flowers sit at the top, the last ones at the edge. Tall ones move up, big ones move out.</p>
      )}
    </section>
  );
}
