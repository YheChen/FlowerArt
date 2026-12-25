"use client";

import { useInBrowser } from "@/components/useInBrowser";
import { Builder } from "./Builder";

/** Leaves the page empty until the browser can say whether there is a draft to go on with. */
export function BuilderPage() {
  return useInBrowser() ? <Builder /> : null;
}
