"use client";

import { useSyncExternalStore } from "react";
import { Builder } from "./Builder";

const never = () => () => {};

/** Leaves the page empty until the browser can say whether there is a draft to go on with. */
export function BuilderPage() {
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  return inBrowser ? <Builder /> : null;
}
