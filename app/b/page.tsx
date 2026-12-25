import type { Metadata } from "next";
import { LinkedBouquet } from "@/components/Recipient/LinkedBouquet";
import { GIFT_TITLE } from "@/lib/app";

export const metadata: Metadata = { title: GIFT_TITLE };

export default function LinkPage() {
  return <LinkedBouquet />;
}
