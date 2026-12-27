import { SPECIES } from "@/lib/engine/species";
import { accentOf, difference, fabricTones, hexOf, isCustom, petalTones } from "./color";
import { COLOR, GREEN, PAPER, RESOLUTION, RIBBON } from "./ids";
import type { ColorId, CustomColor, FlowerId, GreenName, PaperId, ResolutionId, RibbonId, TonePair } from "./types";

export type FlowerInfo = {
  id: FlowerId;
  name: string;
  plural: string;
  short?: string;
  defaultColor: ColorId;
  colors: readonly ColorId[];
};
export type ColorInfo = { id: ColorId; name: string; tones: TonePair };
export type PaperInfo = { id: PaperId; name: string; tones: TonePair };
export type RibbonInfo = {
  id: RibbonId;
  name: string;
  tones: TonePair;
  /** Used for the interface. At least 4.5:1 against the page background. */
  accent: string;
};
export type GreenInfo = { id: number; key: GreenName; name: string };
export type ResolutionInfo = {
  id: ResolutionId;
  name: string;
  /** Steps toward finer characters, or toward coarser ones below 0. See `resizeCell`. */
  steps: number;
};

/** Names and colors live in each species file, so a new flower is described in one place. */
export const FLOWERS: readonly FlowerInfo[] = SPECIES;

export const COLORS: readonly ColorInfo[] = [
  { id: COLOR.red, name: "red", tones: ["#7d0618", "#ff5468"] },
  { id: COLOR.blush, name: "blush", tones: ["#b03a66", "#ffdce6"] },
  { id: COLOR.pink, name: "pink", tones: ["#c21f68", "#ffb6d3"] },
  { id: COLOR.coral, name: "coral", tones: ["#d6402b", "#ffb38f"] },
  { id: COLOR.peach, name: "peach", tones: ["#d9682e", "#ffd9b0"] },
  { id: COLOR.yellow, name: "yellow", tones: ["#e08a00", "#ffe45c"] },
  { id: COLOR.white, name: "white", tones: ["#98997f", "#fffdf4"] },
  { id: COLOR.lilac, name: "lilac", tones: ["#7d4fae", "#ead6ff"] },
  { id: COLOR.purple, name: "purple", tones: ["#5a2391", "#d3a2ff"] },
  { id: COLOR.blue, name: "blue", tones: ["#2447a8", "#a9ccff"] },
];

/** Everyday names for picked colors, where none of the listed ones is close. */
const OTHER_NAMES: readonly (readonly [name: string, hex: string])[] = [
  ["black", "#141414"],
  ["dark gray", "#4a4a4a"],
  ["gray", "#858585"],
  ["light gray", "#c8c8c8"],
  ["cream", "#fbeccb"],
  ["beige", "#dcc6a0"],
  ["brown", "#7a4a24"],
  ["dark brown", "#33190c"],
  ["burgundy", "#6e1026"],
  ["red", "#e0202c"],
  ["orange", "#ff8c1a"],
  ["gold", "#d4a017"],
  ["olive", "#7c7a22"],
  ["lime", "#a8e61d"],
  ["mint", "#b4f0cf"],
  ["green", "#6fcf7f"],
  ["green", "#1f9e35"],
  ["dark green", "#14502a"],
  ["dark green", "#2c4a1e"],
  ["sage", "#9db08c"],
  ["dark teal", "#0c434c"],
  ["teal", "#13807f"],
  ["turquoise", "#2fdcd8"],
  ["blue", "#2456e6"],
  ["blue", "#4c82b6"],
  ["navy", "#15235f"],
  ["pale blue", "#dfe7fb"],
  ["pale blue", "#b4dbe8"],
  ["dark purple", "#3c1266"],
  ["purple", "#7d2cc4"],
  ["magenta", "#d61fb8"],
  ["hot pink", "#ff3d94"],
  ["mauve", "#a77a9c"],
  ["dusty pink", "#bd8a8e"],
];

export const PAPERS: readonly PaperInfo[] = [
  { id: PAPER.kraft, name: "kraft", tones: ["#9e7045", "#edc794"] },
  { id: PAPER.ivory, name: "ivory", tones: ["#a89878", "#fbf1da"] },
  { id: PAPER.rose, name: "dusty rose", tones: ["#94566a", "#f0bcc4"] },
  { id: PAPER.sage, name: "sage", tones: ["#5f7a5c", "#c8dcb8"] },
  { id: PAPER.slate, name: "slate", tones: ["#4a5878", "#b4c4de"] },
];

export const RIBBONS: readonly RibbonInfo[] = [
  { id: RIBBON.crimson, name: "crimson", tones: ["#8f1028", "#f0425c"], accent: "#f0607a" },
  { id: RIBBON.pink, name: "pink", tones: ["#b8386f", "#ff9cc4"], accent: "#ff9cc4" },
  { id: RIBBON.cream, name: "cream", tones: ["#b09a72", "#fff3d6"], accent: "#f3dfb6" },
  { id: RIBBON.gold, name: "gold", tones: ["#9a6a10", "#ffd166"], accent: "#e9b949" },
  { id: RIBBON.forest, name: "forest", tones: ["#1f5a35", "#7fce8f"], accent: "#7cc48a" },
  { id: RIBBON.sky, name: "sky", tones: ["#2c5a9c", "#9cc8ff"], accent: "#8dbcf5" },
  { id: RIBBON.plum, name: "plum", tones: ["#5b2470", "#d59bea"], accent: "#c994de" },
];

export const GREENS: readonly GreenInfo[] = [
  { id: GREEN.eucalyptus, key: "eucalyptus", name: "eucalyptus" },
  { id: GREEN.fern, key: "fern", name: "fern" },
  { id: GREEN.babysbreath, key: "babysbreath", name: "baby's breath" },
];

/** From coarse to fine, like on the slider. */
export const RESOLUTIONS: readonly ResolutionInfo[] = [
  { id: RESOLUTION.lowest, name: "lowest", steps: -2 },
  { id: RESOLUTION.low, name: "low", steps: -1 },
  { id: RESOLUTION.normal, name: "normal", steps: 0 },
  { id: RESOLUTION.high, name: "high", steps: 1 },
  { id: RESOLUTION.higher, name: "higher", steps: 2 },
  { id: RESOLUTION.highest, name: "highest", steps: 3 },
];

function index<T extends { id: number }>(items: readonly T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) map.set(item.id, item);
  return map;
}

const flowerById = index(FLOWERS);
const colorById = index(COLORS);
const paperById = index(PAPERS);
const ribbonById = index(RIBBONS);
const greenById = index(GREENS);
const resolutionById = index(RESOLUTIONS);

function pick<T>(map: Map<number, T>, id: number, what: string): T {
  const found = map.get(id);
  if (!found) throw new Error(`Unknown ${what} id ${id}`);
  return found;
}

/** What people would call a picked color. Only for descriptions, so close is good enough. */
function nameOf(color: CustomColor): string {
  const hex = hexOf(color);
  let name = "";
  let nearest = Infinity;
  const compare = (other: string, sample: string) => {
    const distance = difference(hex, sample);
    if (distance >= nearest) return;
    nearest = distance;
    name = other;
  };
  for (const listed of COLORS) compare(listed.name, listed.tones[1]);
  for (const [other, sample] of OTHER_NAMES) compare(other, sample);
  return name;
}

export const getFlower = (id: FlowerId) => pick(flowerById, id, "flower");

export function getColor(id: ColorId): ColorInfo {
  return isCustom(id) ? { id, name: nameOf(id), tones: petalTones(id) } : pick(colorById, id, "color");
}

export function getPaper(id: PaperId): PaperInfo {
  return isCustom(id) ? { id, name: nameOf(id), tones: fabricTones(id) } : pick(paperById, id, "paper");
}

export function getRibbon(id: RibbonId): RibbonInfo {
  return isCustom(id) ? { id, name: nameOf(id), tones: fabricTones(id), accent: accentOf(id) } : pick(ribbonById, id, "ribbon");
}

export const getResolution = (id: ResolutionId = RESOLUTION.normal) => pick(resolutionById, id, "resolution");

export const isFlowerId = (id: number): id is FlowerId => flowerById.has(id);
export const isColorId = (id: number): id is ColorId => colorById.has(id) || isCustom(id);
export const isPaperId = (id: number): id is PaperId => paperById.has(id) || isCustom(id);
export const isRibbonId = (id: number): id is RibbonId => ribbonById.has(id) || isCustom(id);
export const isResolutionId = (id: number): id is ResolutionId => resolutionById.has(id);

export function greenFromId(id: number): GreenName | undefined {
  return greenById.get(id)?.key;
}
