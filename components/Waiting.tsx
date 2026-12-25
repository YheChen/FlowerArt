import styles from "./Waiting.module.css";

/** Fills the page until the browser can draw. On a slow connection it says that something is coming. */
export function Waiting({ children }: { children: string }) {
  return <p className={styles.waiting}>{children}</p>;
}
