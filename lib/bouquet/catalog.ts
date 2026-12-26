import { SPECIES } from "@/lib/engine/species";
import { COLOR, GREEN, PAPER, RESOLUTION, RIBBON } from "./ids";
import type { ColorId, FlowerId, GreenName, PaperId, ResolutionId, RibbonId, TonePair } from "./types";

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

export const PAPERS: readonly PaperInfo[] = [
  { id: PAPER.kraft, name: "kraft", tones: ["#9e7045", "#edc794"] },
  { id: PAPER.ivory, name: "ivory", tones: ["#a89878", "#fbf1da"] },
  { id: PAPER.rose, name: "dusty rose", tones: ["#94566a", "#f0bcc4"] },
  { id: PAPER.sage, name: "sage", tones: ["#5f7a5c", "#c8dcb8"] },
  { id: PAPER.slate, name: "slate", tones: ["#4a5878", "#b4c4de"] },
];

export const RIBBONS: readonly RibbonInfo[] = [
  { id: RIBBON.crimson, name: "crimson", tones: ["#8f1028", "#f0425c"], accent: "#f0607a" },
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

export const getFlower = (id: FlowerId) => pick(flowerById, id, "flower");
export const getColor = (id: ColorId) => pick(colorById, id, "color");
export const getPaper = (id: PaperId) => pick(paperById, id, "paper");
export const getRibbon = (id: RibbonId) => pick(ribbonById, id, "ribbon");
export const getResolution = (id: ResolutionId = RESOLUTION.normal) => pick(resolutionById, id, "resolution");

export const isFlowerId = (id: number): id is FlowerId => flowerById.has(id);
export const isColorId = (id: number): id is ColorId => colorById.has(id);
export const isPaperId = (id: number): id is PaperId => paperById.has(id);
export const isRibbonId = (id: number): id is RibbonId => ribbonById.has(id);
export const isResolutionId = (id: number): id is ResolutionId => resolutionById.has(id);

export function greenFromId(id: number): GreenName | undefined {
  return greenById.get(id)?.key;
}
