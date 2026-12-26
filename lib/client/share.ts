import { getResolution } from "@/lib/bouquet/catalog";
import { encode } from "@/lib/bouquet/codec";
import type { Bouquet } from "@/lib/bouquet/types";
import { resizeCell } from "@/lib/engine/grid";
import { composeScene, type Picture } from "@/lib/engine/scene";
import { drawScene, sceneToText } from "@/lib/engine/still";
import { DEFAULT_PITCH } from "@/lib/engine/view";
import { KIT, getPen } from "./kit";

/** The bouquet sits behind the "#", a part of the address that browsers never send to a server. */
export function longLink(bouquet: Bouquet): string {
  return `${window.location.origin}/b#${encode(bouquet)}`;
}

/** Whether this server can store bouquets. Any trouble counts as a no, because long links always work. */
export async function canShorten(): Promise<boolean> {
  try {
    const response = await fetch("/api/health");
    const health: unknown = await response.json();
    return typeof health === "object" && health !== null && "shortLinks" in health && health.shortLinks === true;
  } catch {
    return false;
  }
}

export type ShortLink = { ok: true; link: string } | { ok: false; reason: "limit" | "failed" };

/** Stores the bouquet on the server and returns the address of its short link. */
export async function shortLink(bouquet: Bouquet): Promise<ShortLink> {
  try {
    const response = await fetch("/api/bouquets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: encode(bouquet) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 429) return { ok: false, reason: "limit" };
    const answer: unknown = await response.json();
    if (response.ok && typeof answer === "object" && answer !== null && "id" in answer && typeof answer.id === "string") {
      return { ok: true, link: `${window.location.origin}/s/${answer.id}` };
    }
  } catch {
    // No connection, no answer in time or no JSON. The long link stays.
  }
  return { ok: false, reason: "failed" };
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

const PNG = { width: 1560, height: 1872, cellW: 12 };

/** The front of the bouquet, about 1560 by 1872 pixels at every resolution. */
export async function bouquetAsPng(bouquet: Bouquet): Promise<Blob> {
  const cellW = Math.round(resizeCell(PNG.cellW, getResolution(bouquet.resolution).steps));
  const cols = Math.floor(PNG.width / cellW);
  const rows = Math.floor(PNG.height / cellW / 2);
  const picture: Picture = { cols, rows, cellW, dpr: 2, top: 0, bottom: 0 };
  await getPen(cellW);
  const image = drawScene(KIT, composeScene(bouquet), picture, { yaw: 0, pitch: DEFAULT_PITCH });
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
