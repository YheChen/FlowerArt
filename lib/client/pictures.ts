import type { ColorId, FlowerId } from "@/lib/bouquet/types";
import { drawPortrait, type Image } from "@/lib/engine/still";
import { getPen, whenIdle } from "./kit";

/** Small pictures of single flowers, drawn one by one whenever the page has nothing else to do. */

/** Characters across a picture. More makes the flower clearer, fewer keeps the characters readable. */
const COLUMNS = 34;
const SMALLEST_CELL = 3;
/** Pictures to remember. A color picker can ask for hundreds of colors in a minute. */
const MOST = 150;

type Job = { flower: FlowerId; color: ColorId; size: number; done(image: Image): void };

const finished = new Map<string, Image>();
const waiting = new Set<Job>();
let busy = false;

const nameOf = ({ flower, color, size }: Job) => `${flower}:${color}:${size}`;

async function draw(job: Job): Promise<Image> {
  const cellW = Math.max(SMALLEST_CELL, Math.round(job.size / COLUMNS));
  const rows = Math.max(1, Math.floor(job.size / (cellW * 2)));
  return drawPortrait(await getPen(cellW), job.flower, job.color, rows * 2, rows);
}

function work(): void {
  if (busy || waiting.size === 0) return;
  busy = true;
  whenIdle(async () => {
    const [job] = waiting;
    if (job) {
      waiting.delete(job);
      const name = nameOf(job);
      const image = finished.get(name) ?? (await draw(job));
      finished.set(name, image);
      if (finished.size > MOST) finished.delete(finished.keys().next().value!);
      job.done(image);
    }
    busy = false;
    work();
  });
}

/**
 * Draws a flower into a square of `size` device pixels. Pictures that exist already arrive at
 * once. Returns a function that cancels the order.
 */
export function requestPicture(flower: FlowerId, color: ColorId, size: number, done: (image: Image) => void): () => void {
  const job: Job = { flower, color, size, done };
  const ready = finished.get(nameOf(job));
  if (ready) {
    done(ready);
    return () => undefined;
  }
  waiting.add(job);
  work();
  return () => {
    waiting.delete(job);
    job.done = () => undefined;
  };
}
