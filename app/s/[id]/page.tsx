import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gift } from "@/components/Recipient/Gift";
import { GIFT_TITLE } from "@/lib/app";
import { loadBouquet } from "@/lib/server/bouquets";
import { getDb } from "@/lib/server/db";

export const metadata: Metadata = { title: GIFT_TITLE };

export default async function ShortLinkPage({ params }: PageProps<"/s/[id]">) {
  const { id } = await params;
  const db = getDb();
  const payload = db && (await loadBouquet(db, id));
  if (!payload) notFound();
  return <Gift payload={payload} />;
}
