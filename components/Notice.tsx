import Link from "next/link";
import type { ReactNode } from "react";
import controls from "./controls.module.css";
import styles from "./Notice.module.css";

type Props = {
  title: string;
  children: ReactNode;
  /** Adds a button that tries the same thing once more. */
  retry?: () => void;
};

/** A full page that says what went wrong and what to do now. */
export function Notice({ title, children, retry }: Props) {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.text}>{children}</p>
      <div className={styles.buttons}>
        {retry && (
          <button type="button" className={controls.primary} onClick={retry}>
            Try again
          </button>
        )}
        <Link href="/make" className={retry ? controls.button : controls.primary}>
          Make a bouquet
        </Link>
      </div>
    </main>
  );
}
