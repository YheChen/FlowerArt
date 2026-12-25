import "react";

declare module "react" {
  interface CSSProperties {
    /** The ribbon color that the interface borrows, see globals.css. */
    "--accent"?: string;
  }
}
