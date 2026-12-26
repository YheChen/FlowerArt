import { notFound } from "next/navigation";
import { Gift } from "@/components/Recipient/Gift";
import { GIFT_METADATA } from "@/lib/app";
import { getStore, loadBouquet } from "@/lib/server/store";

export const metadata = GIFT_METADATA;

export default async function ShortLinkPage({ params }: PageProps<"/s/[id]">) {
  const { id } = await params;
  const store = getStore();
  const payload = store && (await loadBouquet(store, id));
  if (!payload) notFound();
  return <Gift payload={payload} />;
}
