"use client";

import { Notice } from "@/components/Notice";

/** Shown when something breaks that nobody expected, for example when the database does not answer. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <Notice title="Something went wrong" retry={retry}>
      This is not your fault. Trying again in a moment often helps.
    </Notice>
  );
}
