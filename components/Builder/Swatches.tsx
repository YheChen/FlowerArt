import { useState } from "react";
import { customColor, hexOf, isCustom } from "@/lib/bouquet/color";
import type { CustomColor, TonePair } from "@/lib/bouquet/types";
import styles from "./Swatches.module.css";

type Option<T> = { id: T; name: string; tones: TonePair };
type Props<T> = {
  legend: string;
  /** Has to be unique on the page. */
  name: string;
  options: readonly Option<T>[];
  /** Knows the tones of every color, also of one that is not in the list. */
  look(id: T | CustomColor): Option<T | CustomColor>;
  value: T | CustomColor;
  /** Writes the name next to each color. Without it the names are only for screen readers and tooltips. */
  named?: boolean;
  onChange(id: T | CustomColor): void;
  /** The color picker is about to open. */
  onOpen(): void;
};

function Chip({ tones: [deep, light] }: { tones: TonePair }) {
  return <span className={styles.chip} style={{ background: light, borderBottomColor: deep }} />;
}

/** A row of colors to choose one from, and a color picker for all the others. Real radio buttons, so the arrow keys work. */
export function Swatches<T extends number>({ legend, name, options, look, value, named = false, onChange, onOpen }: Props<T>) {
  // The last color from the picker stays on offer after somebody goes back to the list.
  const [own, setOwn] = useState<CustomColor | null>(null);
  const custom = isCustom(value);
  if (custom && value !== own) setOwn(value);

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
            <Chip tones={option.tones} />
            <span className={named ? undefined : "hidden"}>{option.name}</span>
          </label>
        ))}
        <label className={`${styles.option} ${styles.custom} ${custom ? styles.chosen : ""}`}>
          <input
            type="color"
            className={styles.picker}
            // It opens at the color in use, so a small change there is a small change here.
            value={own === null ? look(value).tones[1] : hexOf(own)}
            onClick={() => {
              onOpen();
              if (own !== null) onChange(own);
            }}
            onChange={(event) => onChange(customColor(event.target.value))}
          />
          {own === null ? <span className={`${styles.chip} ${styles.wheel}`} /> : <Chip tones={look(own).tones} />}
          <span>
            custom<span className="hidden"> color{custom && ", in use"}</span>
          </span>
        </label>
      </div>
    </fieldset>
  );
}
