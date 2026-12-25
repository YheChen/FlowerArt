import type { Metadata } from "next";
import { BuilderPage } from "@/components/Builder/BuilderPage";

export const metadata: Metadata = { title: "Make a bouquet" };

export default function MakePage() {
  return <BuilderPage />;
}
