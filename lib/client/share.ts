import { encode } from "@/lib/bouquet/codec";
import type { Bouquet } from "@/lib/bouquet/types";
import { composeScene, type Picture } from "@/lib/engine/scene";
import { drawScene, sceneToText } from "@/lib/engine/still";
import { DEFAULT_PITCH } from "@/lib/engine/view";
import { KIT, getPen } from "./kit";

/** The bouquet sits behind the "#", a part of the address that browsers never send to a server. */
export function longLink(bouquet: Bouquet): string {
  return `${window.location.origin}/b#${encode(bouquet)}`;
}

/** Copies text. Returns false when the browser does not allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Pages without https have no clipboard. The old way still works there.
  }
  const before = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  document.body.append(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  return copied;
}

/** Characters across the plain text picture. Most mail programs show this many without wrapping. */
const TEXT_COLUMNS = 64;

/** The bouquet as plain characters, followed by the letter. */
export async function bouquetAsText(bouquet: Bouquet): Promise<string> {
  const { match } = await getPen(10);
  const parts = [sceneToText(composeScene(bouquet), match, TEXT_COLUMNS)];
  if (bouquet.to.trim() !== "") parts.push(`To ${bouquet.to.trim()}`);
  if (bouquet.message.trim() !== "") parts.push(bouquet.message.trim());
  if (bouquet.from.trim() !== "") parts.push(`From ${bouquet.from.trim()}`);
  return parts.join("\n\n");
}

const PNG: Picture = { cols: 130, rows: 78, cellW: 12, dpr: 2, top: 0, bottom: 0 };

/** The front of the bouquet, 1560 by 1872 pixels. */
export async function bouquetAsPng(bouquet: Bouquet): Promise<Blob> {
  await getPen(PNG.cellW);
  const image = drawScene(KIT, composeScene(bouquet), PNG, { yaw: 0, pitch: DEFAULT_PITCH });
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be saved"))), "image/png");
  });
}

export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Safari starts the download a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
