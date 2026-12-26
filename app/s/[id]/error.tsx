"use client";

import { Notice } from "@/components/Notice";

/** Shown when the store does not answer, for example because the computer at home is switched off. */
export default function BouquetOutOfReach({ retry }: { retry: () => void }) {
  return (
    <Notice title="This bouquet is out of reach" retry={retry}>
      Your link is fine, but the computer that keeps the bouquet does not answer right now. Please try again a little later.
    </Notice>
  );
}
