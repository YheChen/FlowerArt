import Link from "next/link";
import type { ReactNode } from "react";
import controls from "./controls.module.css";
import styles from "./Notice.module.css";

/** A full page that says what went wrong and what to do now. */
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.text}>{children}</p>
      <Link href="/make" className={controls.primary}>
        Make a bouquet
      </Link>
    </main>
  );
}
