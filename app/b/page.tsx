import type { Metadata } from "next";
import { LinkedGift } from "@/components/Recipient/LinkedGift";
import { GIFT_TITLE } from "@/lib/app";

export const metadata: Metadata = { title: GIFT_TITLE };

export default function LinkPage() {
  return <LinkedGift />;
}
