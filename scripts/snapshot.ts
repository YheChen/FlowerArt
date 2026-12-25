/**
 * Renders the flowers on the CPU and writes PNGs, so the look can be checked without a browser.
 *
 *   npm run snapshot              every sheet
 *   npm run snapshot species      one sheet: species, bouquet or unwrap
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { PNG } from "pngjs";
import { getColor } from "@/lib/bouquet/catalog";
import { COLOR, FLOWER } from "@/lib/bouquet/ids";
import type { ColorId, FlowerId, Stem } from "@/lib/bouquet/types";
import { buildAtlas, type Atlas, type CanvasFactory } from "@/lib/engine/atlas";
import { buildBouquet } from "@/lib/engine/bouquet";
import { compositeCells } from "@/lib/engine/composite";
import { renderCells } from "@/lib/engine/cpu";
import { createMatcher } from "@/lib/engine/glyphs";
import { hexToRgb, normalize } from "@/lib/engine/math";
import { frame, Mesh } from "@/lib/engine/mesh";
import { createRng } from "@/lib/engine/rng";
import { getSpecies, SPECIES } from "@/lib/engine/species";
import type { View } from "@/lib/engine/view";

const OUT = process.env.OUT ?? "snapshots";
const FONT = process.env.FONT ?? "app/fonts/plex-mono-latin-700.woff2";
const CELL = Number(process.env.CELL ?? 6);
GlobalFonts.registerFromPath(FONT, "Atlas");

const atlas: Atlas = buildAtlas(createCanvas as unknown as CanvasFactory, "Atlas", 700, CELL);
const match = createMatcher(atlas.coverage);

type Image = { width: number; height: number; data: Uint8ClampedArray };

function sheet(images: Image[], columns: number): Image {
  const w = images[0].width;
  const h = images[0].height;
  const rows = Math.ceil(images.length / columns);
  const out: Image = { width: w * columns, height: h * rows, data: new Uint8ClampedArray(w * columns * h * rows * 4) };
  images.forEach((image, i) => {
    const ox = (i % columns) * w;
    const oy = Math.floor(i / columns) * h;
    for (let y = 0; y < h; y++) {
      out.data.set(image.data.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * out.width + ox) * 4);
    }
  });
  return out;
}

function save(name: string, image: Image): void {
  mkdirSync(OUT, { recursive: true });
  const png = new PNG({ width: image.width, height: image.height });
  png.data = Buffer.from(image.data.buffer);
  writeFileSync(`${OUT}/${name}.png`, PNG.sync.write(png));
  console.log(`${OUT}/${name}.png  ${image.width}x${image.height}`);
}

function view(partial: Partial<View>): View {
  return { yaw: 0, pitch: 0.22, roll: 0, scale: 90, centerY: 0, ...partial };
}

function single(f: FlowerId, c: ColorId, cols: number, rows: number, zoom: number): Image {
  const species = getSpecies(f);
  const tones = getColor(c).tones;
  const mesh = new Mesh();
  const upright = f === FLOWER.tulip;
  const up = upright ? normalize([0.12, 0.95, 0.28]) : normalize([0.1, 0.5, 0.86]);
  mesh.head = 1;
  species.build(mesh, frame(up, [0, 0, 0], 1.9), { deep: hexToRgb(tones[0]), light: hexToRgb(tones[1]) }, createRng(3));
  const scale = ((rows * 4) / 4.4) * zoom;
  return compositeCells(renderCells(mesh.finish(), view({ yaw: 0.3, pitch: 0, scale }), cols, rows, match), atlas);
}

const SAMPLE: Stem[] = [
  { f: FLOWER.peony, c: COLOR.blush },
  { f: FLOWER.rose, c: COLOR.red },
  { f: FLOWER.lily, c: COLOR.pink },
  { f: FLOWER.tulip, c: COLOR.coral },
  { f: FLOWER.peony, c: COLOR.white },
  { f: FLOWER.rose, c: COLOR.blush },
  { f: FLOWER.tulip, c: COLOR.purple },
  { f: FLOWER.daisy, c: COLOR.white },
  { f: FLOWER.lily, c: COLOR.white },
  { f: FLOWER.rose, c: COLOR.coral },
  { f: FLOWER.sunflower, c: COLOR.yellow },
  { f: FLOWER.peony, c: COLOR.pink },
];

const sheets: Record<string, () => void> = {
  species() {
    const images: Image[] = [];
    for (const species of SPECIES) images.push(single(species.id, species.defaultColor, 110, 55, 1.35));
    save("species", sheet(images, 3));
  },
  bouquet() {
    const started = performance.now();
    const mesh = buildBouquet(SAMPLE, 7, 1);
    console.log(`mesh ${mesh.triangleCount} triangles, ${mesh.vertexCount} vertices, ${(performance.now() - started).toFixed(0)} ms`);
    const images: Image[] = [];
    for (const yaw of [0, 2.1, Math.PI, 4.6]) {
      images.push(compositeCells(renderCells(mesh, view({ yaw, scale: (400 / 4.4) * 1.05, centerY: -0.35 }), 200, 100, match), atlas));
    }
    save("bouquet", sheet(images, 2));
  },
  unwrap() {
    const images: Image[] = [];
    for (const open of [0, 0.3, 0.5, 0.65, 0.8, 1]) {
      const mesh = buildBouquet(SAMPLE, 7, open);
      images.push(compositeCells(renderCells(mesh, view({ yaw: 0.4 * (1 - open), scale: (260 / 4.4) * 0.95, centerY: -0.15 }), 130, 65, match), atlas));
    }
    save("unwrap", sheet(images, 3));
  },
};

const wanted = process.argv.slice(2);
for (const [name, draw] of Object.entries(sheets)) {
  if (wanted.length === 0 || wanted.includes(name)) draw();
}
