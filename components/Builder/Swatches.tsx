import type { TonePair } from "@/lib/bouquet/types";
import styles from "./Swatches.module.css";

type Option<T> = { id: T; name: string; tones: TonePair };
type Props<T> = {
  legend: string;
  /** Has to be unique on the page. */
  name: string;
  options: readonly Option<T>[];
  value: T;
  /** Writes the name next to each color. Without it the names are only for screen readers and tooltips. */
  named?: boolean;
  onChange(id: T): void;
};

/** A row of colors to choose one from. Real radio buttons, so the arrow keys work. */
export function Swatches<T extends number>({ legend, name, options, value, named = false, onChange }: Props<T>) {
  return (
    <fieldset>
      <legend className={named ? styles.legend : "hidden"}>{legend}</legend>
      <div className={named ? styles.named : styles.plain}>
        {options.map((option) => (
          <label key={option.id} className={styles.option} title={named ? undefined : option.name}>
            <input
              type="radio"
              name={name}
              className="hidden"
              checked={option.id === value}
              onChange={() => onChange(option.id)}
            />
            <span className={styles.chip} style={{ background: option.tones[1], borderBottomColor: option.tones[0] }} />
            <span className={named ? undefined : "hidden"}>{option.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
