import type { Metadata } from "next";

/** The display name lives here and nowhere else. */
export const APP_NAME = "ascii-bouquet";
export const APP_DESCRIPTION = "Pick flowers, write a letter, send a bouquet made of characters.";

export const GIFT_TITLE = "Someone sent you flowers";
const GIFT_DESCRIPTION = "Open the parcel to see them.";

/** What a chat shows below a link. Every page has the same picture of a closed parcel. */
function describe(title: string, description: string): Metadata {
  const images = [{ url: "/parcel.png", width: 1200, height: 630, alt: "A closed parcel, drawn with characters" }];
  return { title, description, openGraph: { type: "website", title, description, images } };
}

export const APP_METADATA = describe(APP_NAME, APP_DESCRIPTION);
/** Every gift says the same, so the preview does not spoil the surprise. */
export const GIFT_METADATA = describe(GIFT_TITLE, GIFT_DESCRIPTION);
