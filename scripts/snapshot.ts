/**
 * Renders the flowers on the CPU and writes PNGs, so the look can be checked without a browser.
 *
 *   npm run snapshot              every sheet
 *   npm run snapshot species      one sheet: species, small, thumbs, empty, surprise, bouquet, garden, counts, unwrap, story, letter or phone
 *   npm run snapshot site         the icons and the preview image of the website and the picture in the README
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createCanvas, GlobalFonts, ImageData } from "@napi-rs/canvas";
import { PNG } from "pngjs";
import { RESOLUTIONS, getColor, getRibbon } from "@/lib/bouquet/catalog";
import { COLOR, FLOWER, PAPER, RIBBON } from "@/lib/bouquet/ids";
import { PRESETS } from "@/lib/bouquet/presets";
import type { Bouquet, ColorId, FlowerId } from "@/lib/bouquet/types";
import type { CanvasFactory } from "@/lib/engine/atlas";
import { buildBouquet, type Arrangement } from "@/lib/engine/bouquet";
import { viewCard } from "@/lib/engine/card";
import { BACKGROUND, compositeCells } from "@/lib/engine/composite";
import { renderCells } from "@/lib/engine/cpu";
import { driftPetals, petalBuffer } from "@/lib/engine/drift";
import { chooseGrid } from "@/lib/engine/grid";
import { composeScene, readingOf, viewScene, type Picture } from "@/lib/engine/scene";
import { hexToRgb, normalize } from "@/lib/engine/math";
import { frame, Mesh } from "@/lib/engine/mesh";
import { createRng } from "@/lib/engine/rng";
import { getSpecies, SPECIES } from "@/lib/engine/species";
import { createPen, drawPortrait, drawScene, type Image, type Kit } from "@/lib/engine/still";
import { Unwrap } from "@/lib/engine/unwrap";
import type { View } from "@/lib/engine/view";
import { LONG_MESSAGE } from "../tests/long-message";

const OUT = process.env.OUT ?? "snapshots";
const FONT = process.env.FONT ?? "app/fonts/plex-mono-latin-700.woff2";
const CELL = Number(process.env.CELL ?? 6);
GlobalFonts.registerFromPath(FONT, "Atlas");
GlobalFonts.registerFromPath("app/fonts/plex-mono-latin-400.woff2", "Letter");

const KIT: Kit = { createCanvas: createCanvas as unknown as CanvasFactory, glyphFont: "Atlas", letterFont: "Letter" };
const { atlas, match } = createPen(KIT, CELL);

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

function save(name: string, image: Image, folder = OUT): void {
  mkdirSync(folder, { recursive: true });
  const png = new PNG({ width: image.width, height: image.height });
  png.data = Buffer.from(image.data.buffer);
  writeFileSync(`${folder}/${name}.png`, PNG.sync.write(png));
  console.log(`${folder}/${name}.png  ${image.width}x${image.height}`);
}

function view(partial: Partial<View>): View {
  return { yaw: 0, pitch: 0.22, roll: 0, scale: 90, centerY: 0, ...partial };
}

/** One flower on its own, seen the way it sits in the front of a bouquet. */
function single(f: FlowerId, c: ColorId, cols: number, rows: number, unit: number): Image {
  const species = getSpecies(f);
  const tones = getColor(c).tones;
  const mesh = new Mesh();
  const lean = species.lean ?? 1;
  const up = normalize([0.1, 1.35 - 0.85 * lean, 0.25 + 0.6 * lean]);
  mesh.head = 1;
  species.build(mesh, frame(up, [0, 0, 0], species.headScale), { deep: hexToRgb(tones[0]), light: hexToRgb(tones[1]) }, createRng(3));
  const data = mesh.finish();
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < data.vertexCount; i++) {
    low = Math.min(low, data.positions[i * 3 + 1]);
    high = Math.max(high, data.positions[i * 3 + 1]);
  }
  // Tall flowers are drawn a little smaller, so they fit in their frame.
  const scale = Math.min(unit, (rows * 4 * 0.92) / (high - low));
  const at = view({ yaw: 0.25, pitch: 0.1, scale, centerY: (low + high) / 2 });
  return compositeCells(renderCells(data, at, cols, rows, match), atlas);
}

const SAMPLE: Arrangement = {
  seed: 7,
  greens: ["babysbreath", "eucalyptus"],
  paper: PAPER.kraft,
  ribbon: RIBBON.crimson,
  stems: [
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
  ],
};

/** Mostly the flowers that SAMPLE leaves out. */
const GARDEN: Arrangement = {
  seed: 21,
  greens: ["fern"],
  paper: PAPER.sage,
  ribbon: RIBBON.gold,
  stems: [
    { f: FLOWER.lavender, c: COLOR.purple },
    { f: FLOWER.hydrangea, c: COLOR.blue },
    { f: FLOWER.ranunculus, c: COLOR.peach },
    { f: FLOWER.cherryBlossom, c: COLOR.blush },
    { f: FLOWER.carnation, c: COLOR.pink },
    { f: FLOWER.orchid, c: COLOR.white },
    { f: FLOWER.lavender, c: COLOR.lilac },
    { f: FLOWER.ranunculus, c: COLOR.yellow },
    { f: FLOWER.hydrangea, c: COLOR.lilac },
    { f: FLOWER.carnation, c: COLOR.red },
    { f: FLOWER.rose, c: COLOR.peach },
    { f: FLOWER.orchid, c: COLOR.purple },
    { f: FLOWER.daisy, c: COLOR.white },
    { f: FLOWER.lily, c: COLOR.coral },
    { f: FLOWER.lavender, c: COLOR.purple },
  ],
};

function letterTo(to: string, from: string, message: string, arrangement: Arrangement = SAMPLE): Bouquet {
  return { v: 1, to, from, message, ...arrangement };
}

function pictureFor(width: number, height: number, dpr: number): Picture {
  return { ...chooseGrid(width, height, dpr), dpr, top: 0, bottom: 0 };
}

/** Exactly what the stage shows on a screen of this size. */
function screen(bouquet: Bouquet, width: number, height: number, dpr: number, yaw: number): Image {
  return drawScene(KIT, composeScene(bouquet), pictureFor(width, height, dpr), { yaw, pitch: 0.22 });
}

/** What the stage shows some seconds after the tap. The keyframes are exact here instead of blended. */
function during(bouquet: Bouquet, picture: Picture, seconds: number, yaw = 0): Image {
  const scene = composeScene(bouquet);
  const parcel = new Unwrap(bouquet, scene.mesh.positions);
  while (parcel.prepare() >= 0);
  if (seconds >= 0) parcel.start();
  parcel.step(Math.max(0, seconds));
  const { open, petals, letter, ...turn } = parcel.moment;
  const pen = createPen(KIT, picture.cellW);
  const at = viewScene(scene, picture, readingOf(scene, picture), {
    yaw: yaw + turn.yaw,
    pitch: 0.22,
    roll: turn.roll,
    letter,
    fit: parcel.fitAt(open, scene.fit),
  });
  const { cols, rows, cellW } = picture;
  const card = scene.card && letter > 0 ? viewCard(scene.card, at, cols, rows, cellW, null, letter) : null;
  const cells = renderCells(buildBouquet(bouquet, { open }), at, cols, rows, pen.match, {
    card: card && scene.card?.mesh,
    cardMatrix: card?.matrix,
    petals: petals === null ? null : driftPetals(parcel.petals, petals, petalBuffer()),
  });
  return compositeCells(cells, pen.atlas, card);
}

/** The bouquet with only its first few stems. */
function first(arrangement: Arrangement, count: number): Arrangement {
  return { ...arrangement, stems: arrangement.stems.slice(0, count) };
}

const sheets: Record<string, () => void> = {
  /** Every flower large. */
  species() {
    const images: Image[] = [];
    for (const species of SPECIES) images.push(single(species.id, species.defaultColor, 100, 50, 142));
    save("species", sheet(images, 4));
  },
  /** Every flower at the size it has inside a bouquet on a laptop. */
  small() {
    const images: Image[] = [];
    for (const species of SPECIES) images.push(single(species.id, species.defaultColor, 60, 26, 68));
    save("small", sheet(images, 4));
  },
  /** Pictures for the flower buttons. */
  thumbs() {
    const images: Image[] = [];
    for (const species of SPECIES) images.push(drawPortrait({ atlas, match }, species.id, species.defaultColor, 36, 18));
    save("thumbs", sheet(images, 6));
  },
  /** Every combination of "Surprise me". */
  surprise() {
    const images: Image[] = [];
    for (const { stems, greens, paper, ribbon } of PRESETS) {
      images.push(screen(letterTo("", "", "", { seed: 11, stems: [...stems], greens: [...greens], paper, ribbon }), 560, 520, 1, 0));
    }
    save("surprise", sheet(images, 5));
  },
  empty() {
    save("empty", screen(letterTo("", "", "", { ...SAMPLE, stems: [], greens: [] }), 900, 760, 1, 0));
  },
  bouquet() {
    const started = performance.now();
    const mesh = buildBouquet(SAMPLE);
    console.log(`mesh ${mesh.triangleCount} triangles, ${mesh.vertexCount} vertices, ${(performance.now() - started).toFixed(0)} ms`);
    const images: Image[] = [];
    for (const yaw of [0, 2.1, Math.PI, 4.6]) {
      images.push(compositeCells(renderCells(mesh, view({ yaw, scale: (400 / 4.4) * 1.05, centerY: -0.35 }), 200, 100, match), atlas));
    }
    save("bouquet", sheet(images, 2));
  },
  garden() {
    const mesh = buildBouquet(GARDEN);
    console.log(`mesh ${mesh.triangleCount} triangles`);
    const images: Image[] = [];
    for (const yaw of [0, 1.6, Math.PI, 4.7]) {
      images.push(compositeCells(renderCells(mesh, view({ yaw, scale: 95, centerY: -0.35 }), 200, 100, match), atlas));
    }
    save("garden", sheet(images, 2));
  },
  /** From a single stem to a full bouquet. */
  counts() {
    const images: Image[] = [];
    for (const count of [1, 2, 3, 5, 8, 12]) {
      const mesh = buildBouquet(first(SAMPLE, count));
      images.push(compositeCells(renderCells(mesh, view({ scale: 62, centerY: -0.35 }), 130, 66, match), atlas));
    }
    save("counts", sheet(images, 3));
  },
  unwrap() {
    const images: Image[] = [];
    for (const open of [0, 0.25, 0.4, 0.5, 0.75, 1]) {
      const mesh = buildBouquet(SAMPLE, { open });
      images.push(compositeCells(renderCells(mesh, view({ yaw: 0.4 * (1 - open), scale: (260 / 4.4) * 0.95, centerY: -0.15 }), 130, 65, match), atlas));
    }
    save("unwrap", sheet(images, 3));
  },
  /** The closed parcel from four sides, then with one stem and with four. */
  parcel() {
    const picture = pictureFor(720, 760, 1);
    const images: Image[] = [];
    for (const yaw of [0, 0.8, Math.PI / 2, Math.PI]) images.push(during(letterTo("", "", ""), picture, -1, yaw));
    for (const count of [1, 4]) images.push(during(letterTo("", "", "", first(SAMPLE, count)), picture, -1));
    save("parcel", sheet(images, 3));
  },
  /** The unwrap as it plays. */
  story() {
    const bouquet = letterTo("Amy", "Leo", LONG_MESSAGE);
    const images: Image[] = [];
    for (const seconds of [0.5, 0.8, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.3, 2.7, 3.2, 3.8]) images.push(during(bouquet, pictureFor(760, 760, 1), seconds));
    save("story", sheet(images, 4));
  },
  /** The same bouquet at every resolution, on a phone and on a laptop. */
  levels() {
    for (const [name, width, height, dpr] of [["phone", 390, 500, 3], ["laptop", 800, 720, 1], ["retina", 640, 640, 2]] as const) {
      for (const { id, name: level, steps } of RESOLUTIONS) {
        const picture: Picture = { ...chooseGrid(width, height, dpr, steps), dpr, top: 0, bottom: 0 };
        const image = drawScene(KIT, composeScene(letterTo("", "", "")), picture, { yaw: 0, pitch: 0.22 });
        console.log(`${name}, ${level}: ${picture.cols} by ${picture.rows} cells of ${picture.cellW} pixels`);
        save(`level-${name}-${id}`, image);
      }
    }
  },
  /** Every paper, closed and while it folds back, with more and more flowers. */
  papers() {
    const picture = pictureFor(600, 620, 1);
    const images: Image[] = [];
    const ribbons = Object.values(RIBBON);
    for (const seconds of [-1, 1.5]) {
      Object.values(PAPER).forEach((paper, i) => {
        const flowers = { ...first(SAMPLE, [1, 3, 5, 9, 15][i]), paper, ribbon: ribbons[i] };
        images.push(during(letterTo("", "", "", flowers), picture, seconds));
      });
    }
    save("papers", sheet(images, 5));
  },
  /** The unwrap from the side and from the back, then with a single stem in another paper. */
  opening() {
    const picture = pictureFor(600, 620, 1);
    const full = letterTo("", "", "");
    const slim = letterTo("", "", "", { ...first(SAMPLE, 1), paper: PAPER.sage, ribbon: RIBBON.gold });
    const moments = [0.4, 1.1, 1.5, 1.9, 2.4];
    const images: Image[] = [];
    for (const seconds of moments) images.push(during(full, picture, seconds, Math.PI / 2));
    for (const seconds of moments) images.push(during(full, picture, seconds, Math.PI));
    for (const seconds of moments) images.push(during(slim, picture, seconds));
    save("opening", sheet(images, 5));
  },
  letter() {
    const long = letterTo("Amy", "Leo", LONG_MESSAGE);
    const images: Image[] = [];
    for (const yaw of [0, 2.1, 2.6, Math.PI]) images.push(screen(long, 1440, 900, 1, yaw));
    save("letter", sheet(images, 2));
  },
  phone() {
    const long = letterTo("Amy", "Leo", LONG_MESSAGE);
    const chinese = letterTo("小美", "妈妈", "生日快乐！愿你每天都有花开，\n每一步都走得稳稳当当。\n外婆说等你回来包饺子。🥟");
    const short = letterTo("Amy", "", "Happy birthday!", first(SAMPLE, 1));
    const images: Image[] = [];
    for (const bouquet of [long, chinese, short]) images.push(screen(bouquet, 390, 844, 2, Math.PI));
    images.push(screen(long, 390, 844, 2, 2.3));
    save("phone", sheet(images, 4));
  },
};

const PAGE = `rgb(${BACKGROUND.join(" ")})`;

/** A square with one large character. An @ is the head of the classic ASCII rose. */
function icon(size: number, share: number): Image {
  const ctx = createCanvas(size, size).getContext("2d");
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = getRibbon(RIBBON.crimson).accent;
  ctx.font = `700 ${size * share}px Atlas`;
  ctx.textAlign = "center";
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText("@");
  ctx.fillText("@", size / 2, (size + up - down) / 2);
  return { width: size, height: size, data: ctx.getImageData(0, 0, size, size).data };
}

/** The closed parcel, 1200 by 630 pixels. Every shared link has this same picture. */
function preview(): Image {
  const picture: Picture = { cols: 150, rows: 39, cellW: 8, dpr: 1, top: 0, bottom: 0 };
  const parcel = during(letterTo("", "", ""), picture, -1);
  const out = createCanvas(1200, 630).getContext("2d");
  out.fillStyle = PAGE;
  out.fillRect(0, 0, 1200, 630);
  out.putImageData(new ImageData(parcel.data as Uint8ClampedArray<ArrayBuffer>, parcel.width, parcel.height), 0, (630 - parcel.height) / 2);
  return { width: 1200, height: 630, data: out.getImageData(0, 0, 1200, 630).data };
}

/** Parcel, bouquet and letter next to each other. */
function overview(): Image {
  const bouquet = letterTo("Amy", "Leo", "Happy birthday!\n\nMay every day of your new year\nbring you flowers.");
  return sheet([during(bouquet, pictureFor(860, 960, 1), -1), screen(bouquet, 860, 960, 1, 0), screen(bouquet, 860, 960, 1, Math.PI)], 3);
}

const wanted = process.argv.slice(2);
if (wanted.includes("site")) {
  save("icon", icon(96, 1.12), "app");
  save("apple-icon", icon(180, 0.86), "app");
  save("parcel", preview(), "public");
  save("overview", overview(), "docs");
}
for (const [name, draw] of Object.entries(sheets)) {
  if (wanted.length === 0 || wanted.includes(name)) draw();
}
