"use client";

import { Waiting } from "@/components/Waiting";
import { useInBrowser } from "@/components/useInBrowser";
import { Builder } from "./Builder";

/** Waits until the browser can say whether there is a draft to go on with. */
export function BuilderPage() {
  return useInBrowser() ? <Builder /> : <Waiting>Fetching the flowers.</Waiting>;
}
