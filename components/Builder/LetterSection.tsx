import controls from "@/components/controls.module.css";
import type { DraftAction } from "@/lib/bouquet/draft";
import { textLength } from "@/lib/bouquet/text";
import { LIMITS, type Bouquet } from "@/lib/bouquet/types";
import styles from "./Builder.module.css";

type Props = Pick<Bouquet, "to" | "from" | "message"> & {
  edit(action: DraftAction): void;
  /** The person started or stopped writing. */
  onWriting(writing: boolean): void;
};

export function LetterSection({ to, from, message, edit, onWriting }: Props) {
  const length = textLength(message);
  return (
    <section className={styles.section} aria-labelledby="letter">
      <h2 id="letter" className={styles.heading}>
        Letter
      </h2>
      <p className={styles.note}>It hangs on the back of the bouquet. Every part is optional.</p>
      <div
        className={styles.letter}
        onFocus={() => onWriting(true)}
        onBlur={(event) => {
          // Only another control counts. A look at the bouquet or at another window does not.
          const next = event.relatedTarget;
          const left = next instanceof HTMLElement && !(next instanceof HTMLCanvasElement);
          if (left && !event.currentTarget.contains(next)) onWriting(false);
        }}
      >
        <label>
          To
          <input
            className={controls.field}
            type="text"
            autoComplete="off"
            value={to}
            onChange={(event) => edit({ type: "text", field: "to", text: event.target.value })}
          />
        </label>
        <label>
          From
          <input
            className={controls.field}
            type="text"
            autoComplete="off"
            value={from}
            onChange={(event) => edit({ type: "text", field: "from", text: event.target.value })}
          />
        </label>
        <label className={styles.message}>
          Message
          <textarea
            className={controls.field}
            rows={6}
            value={message}
            aria-describedby="counter"
            onChange={(event) => edit({ type: "text", field: "message", text: event.target.value })}
          />
        </label>
        <p id="counter" className={styles.counter}>
          {length} of {LIMITS.message}
        </p>
      </div>
    </section>
  );
}
