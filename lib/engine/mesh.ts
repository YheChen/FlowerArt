import type { Rgb, Vec3 } from "./math";

/** Head id 0 is shared by stems and the ribbon. Flower heads start at 1. */
export const HEAD_NONE = 0;
export const HEAD_GREENS = 90;
export const HEAD_WRAPPER = 100;
export const HEAD_CARD = 200;

/** The card keeps one fixed petal id so the text passes can find it. */
export const CARD_ID = 65535;

/** Row-major 3x4 matrix that places a part in the bouquet. */
export type Frame = Float64Array;

export const IDENTITY: Frame = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);

/**
 * Turns +y toward `up`, scales, then moves to `at`. It uses the shortest rotation, which has
 * no jump for any upward direction. That matters because unwrap keyframes are blended.
 */
export function frame(up: Vec3, at: Vec3, scale: number): Frame {
  const [ux, uy, uz] = up;
  // Rotation that takes (0,1,0) to `up`: axis = (uz, 0, -ux), cos = uy.
  const k = 1 / (1 + Math.max(uy, -0.9999));
  const m = new Float64Array(12);
  m[0] = scale * (1 - ux * ux * k);
  m[1] = scale * ux;
  m[2] = scale * (-ux * uz * k);
  m[3] = at[0];
  m[4] = scale * -ux;
  m[5] = scale * uy;
  m[6] = scale * -uz;
  m[7] = at[1];
  m[8] = scale * (-ux * uz * k);
  m[9] = scale * uz;
  m[10] = scale * (1 - uz * uz * k);
  m[11] = at[2];
  return m;
}

/** Places `inner` inside `outer`. */
export function compose(outer: Frame, inner: Frame): Frame {
  const m = new Float64Array(12);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      let sum = c === 3 ? outer[r * 4 + 3] : 0;
      for (let k = 0; k < 3; k++) sum += outer[r * 4 + k] * inner[k * 4 + c];
      m[r * 4 + c] = sum;
    }
  }
  return m;
}

export function place(m: Frame, x: number, y: number, z: number): Vec3 {
  return [
    m[0] * x + m[1] * y + m[2] * z + m[3],
    m[4] * x + m[5] * y + m[6] * z + m[7],
    m[8] * x + m[9] * y + m[10] * z + m[11],
  ];
}

export type MeshData = {
  /** x, y, z per vertex. */
  positions: Float32Array;
  /** r, g, b and how much light reaches the vertex. */
  colors: Uint8Array;
  /** petal id and head id per vertex. */
  ids: Uint16Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
};

export type MeshOptions = {
  /** 0 is a closed bud, 1 is a fully open flower. */
  bloom?: number;
  /** Scales the subdivision of every petal, to stay inside the triangle budget. */
  detail?: number;
  /** Skips colors, ids and indices. Used for unwrap keyframes, which only differ in position. */
  positionsOnly?: boolean;
  /** The first petal gets the id after this one. A second mesh in the same picture needs its own range. */
  idsAfter?: number;
};

export type GridPoint = (u: number, v: number) => Vec3;
export type GridColor = (u: number, v: number) => Rgb;

function grow<T extends Float32Array | Uint8Array | Uint16Array | Uint32Array>(source: T, needed: number): T {
  if (needed <= source.length) return source;
  let size = source.length * 2;
  while (size < needed) size *= 2;
  const next = new (source.constructor as new (n: number) => T)(size);
  next.set(source as never);
  return next;
}

export class Mesh {
  head = HEAD_NONE;
  /** How much light reaches a point. The inside of a bouquet is darker than its surface. */
  cover: (x: number, y: number, z: number) => number = () => 1;
  /** Moves every point before it is stored. Keeps the flowers inside the closed parcel. */
  warp: ((x: number, y: number, z: number) => Vec3) | null = null;
  readonly bloom: number;
  readonly detail: number;
  readonly positionsOnly: boolean;

  private positions = new Float32Array(3 * 8192);
  private colors = new Uint8Array(4 * 8192);
  private ids = new Uint16Array(2 * 8192);
  private indices = new Uint32Array(3 * 16384);
  private vertices = 0;
  private indexCount = 0;
  private petals = 0;

  constructor(options: MeshOptions = {}) {
    this.bloom = options.bloom ?? 1;
    this.detail = options.detail ?? 1;
    this.positionsOnly = options.positionsOnly ?? false;
    this.petals = options.idsAfter ?? 0;
  }

  get triangleCount(): number {
    return this.indexCount / 3;
  }

  get vertexCount(): number {
    return this.vertices;
  }

  /** Rounds a subdivision count after applying the detail factor. */
  steps(n: number, least = 2): number {
    return Math.max(Math.min(n, least), Math.round(n * this.detail));
  }

  /**
   * Adds one surface with its own petal id. `u` runs 0 to 1 over `nu` steps and `v` runs
   * -1 to 1 over `nv` steps.
   */
  grid(nu: number, nv: number, point: GridPoint, color: GridColor, fixedId?: number): void {
    const count = (nu + 1) * (nv + 1);
    const base = this.vertices;
    this.positions = grow(this.positions, (base + count) * 3);
    let p = base * 3;
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const free = point(i / nu, (j / nv) * 2 - 1);
        const at = this.warp ? this.warp(free[0], free[1], free[2]) : free;
        this.positions[p++] = at[0];
        this.positions[p++] = at[1];
        this.positions[p++] = at[2];
      }
    }
    this.vertices += count;
    if (this.positionsOnly) return;

    const id = fixedId ?? ++this.petals;
    if (id > 65535) throw new Error("Too many petals for a 16 bit id");
    this.colors = grow(this.colors, (base + count) * 4);
    this.ids = grow(this.ids, (base + count) * 2);
    this.indices = grow(this.indices, this.indexCount + nu * nv * 6);
    let c = base * 4;
    let d = base * 2;
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const rgb = color(i / nu, (j / nv) * 2 - 1);
        this.colors[c++] = Math.round(Math.max(0, Math.min(1, rgb[0])) * 255);
        this.colors[c++] = Math.round(Math.max(0, Math.min(1, rgb[1])) * 255);
        this.colors[c++] = Math.round(Math.max(0, Math.min(1, rgb[2])) * 255);
        const at = d >> 1;
        const lit = this.cover(this.positions[at * 3], this.positions[at * 3 + 1], this.positions[at * 3 + 2]);
        this.colors[c++] = Math.round(Math.max(0, Math.min(1, lit)) * 255);
        this.ids[d++] = id;
        this.ids[d++] = this.head;
      }
    }
    const row = nv + 1;
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = base + i * row + j;
        const b = a + row;
        this.indices[this.indexCount++] = a;
        this.indices[this.indexCount++] = b;
        this.indices[this.indexCount++] = b + 1;
        this.indices[this.indexCount++] = a;
        this.indices[this.indexCount++] = b + 1;
        this.indices[this.indexCount++] = a + 1;
      }
    }
  }

  finish(): MeshData {
    return {
      positions: this.positions.slice(0, this.vertices * 3),
      colors: this.colors.slice(0, this.positionsOnly ? 0 : this.vertices * 4),
      ids: this.ids.slice(0, this.positionsOnly ? 0 : this.vertices * 2),
      indices: this.indices.slice(0, this.indexCount),
      vertexCount: this.vertices,
      triangleCount: this.triangleCount,
    };
  }
}
