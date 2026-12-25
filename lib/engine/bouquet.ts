import { getColor } from "@/lib/bouquet/catalog";
import type { Stem } from "@/lib/bouquet/types";
import { GOLDEN, hexToRgb, mix, normalize, ramp, smoothstep, type Rgb, type Vec3 } from "./math";
import { frame, HEAD_NONE, HEAD_WRAPPER, IDENTITY, Mesh, place, type MeshData } from "./mesh";
import { ball, petal } from "./petal";
import { createRng, hash32 } from "./rng";
import { getSpecies } from "./species";

function tube(mesh: Mesh, a: Vec3, b: Vec3, radius: number, color: Rgb): void {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(d[0], d[1], d[2]);
  const at = frame(normalize(d), a, 1);
  mesh.grid(4, 6, (u, v) => place(at, radius * Math.cos(v * Math.PI), u * length, radius * Math.sin(v * Math.PI)), () => color);
}

export function buildBouquet(stems: readonly Stem[], seed: number, open = 1): MeshData {
  const mesh = new Mesh({ bloom: smoothstep((open - 0.45) / 0.55) });
  const spread = 0.62 + 0.38 * ramp(open, 0.3, 0.9);
  const n = stems.length;
  const bind: Vec3 = [0, -1.55, 0];
  for (let i = 0; i < n; i++) {
    const rng = createRng(hash32(seed, i));
    const t = (i + 0.35) / n;
    const polar = Math.acos(1 - t * 0.93);
    const a = i * GOLDEN;
    const d: Vec3 = [Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a)];
    const radius = n < 5 ? 0.75 : 1.05;
    const pos: Vec3 = [d[0] * radius * 1.05 * spread, d[1] * radius * 0.8 * spread - 0.05, d[2] * radius * 1.05 * spread];
    const up = normalize([d[0], d[1] + 0.35, d[2]]);
    const species = getSpecies(stems[i].f);
    const tones = getColor(stems[i].c).tones;
    mesh.head = i + 1;
    species.build(mesh, frame(up, pos, species.headScale), { deep: hexToRgb(tones[0]), light: hexToRgb(tones[1]) }, rng);
    mesh.head = HEAD_NONE;
    tube(mesh, [pos[0] - up[0] * 0.1, pos[1] - up[1] * 0.1, pos[2] - up[2] * 0.1], bind, 0.03, [0.25, 0.5, 0.2]);
    tube(mesh, bind, [-d[0] * 0.32, -2.35 - rng() * 0.2, -d[2] * 0.32], 0.035, [0.3, 0.55, 0.22]);
  }
  const rng = createRng(hash32(seed, 1000));
  for (let i = 0; i < 16; i++) {
    const a = i * GOLDEN + 0.4;
    petal(mesh, frame([0, 1, 0], [0, -0.55, 0], 1), {
      th: a, r0: 0.5, length: 1.12, width: 0.4, profile: "pointed", a0: 0.7, a1: -0.35 + rng() * 0.4, cup: 0.12, nu: 10, nv: 6,
      color: (u, v) => Math.abs(v) < 0.12 ? [0.55, 0.75, 0.4] : mix([0.1, 0.3, 0.13], [0.35, 0.62, 0.28], u * 0.6 + 0.4 * Math.abs(Math.sin(u * 22 - Math.abs(v) * 5))),
    });
  }
  for (let i = 0; i < 60; i++) {
    const a = i * GOLDEN;
    const polar = 0.25 + 1.25 * rng();
    const r = (1.5 + 0.18 * rng()) * spread * (open < 1 ? 0.93 : 1);
    ball(mesh, IDENTITY, [Math.sin(polar) * Math.cos(a) * r, Math.cos(polar) * r * 0.95 - 0.05, Math.sin(polar) * Math.sin(a) * r], 0.03, [1, 1, 0.96], 1, 3);
  }
  mesh.head = HEAD_WRAPPER;
  const sections = 12;
  for (let g = 0; g < sections; g++) {
    const k = smoothstep(open * 1.5 - (0.5 * ((g * 5) % sections)) / sections);
    const angle = (v: number) => ((g + 0.5 + v * 0.5) * Math.PI * 2) / sections;
    mesh.grid(18, 10, (u, v) => {
      const a = angle(v);
      const rOpen = 0.17 + 1.02 * Math.pow(u, 0.9) + 0.05 * u * Math.sin(a * 14);
      const yOpen = -1.55 + 1.12 * u + 0.1 * u * Math.sin(a * 5 + 1);
      const rClosed = u < 0.5 ? 0.17 + 1.18 * Math.sin(u * Math.PI) : 0.1 + 1.25 * Math.pow(Math.max(0, Math.cos((u - 0.5) * Math.PI)), 0.8) + 0.03 * Math.sin(a * 12);
      const yClosed = -1.55 + 3.25 * Math.pow(u, 1.05);
      const r = rClosed + (rOpen - rClosed) * k + Math.sin(k * Math.PI) * 0.55 * u * u;
      const y = yClosed + (yOpen - yClosed) * k;
      return [r * Math.cos(a), y, r * Math.sin(a)];
    }, (u, v) => mix([0.62, 0.44, 0.27], [0.93, 0.78, 0.58], 0.25 + 0.75 * u * (0.75 + 0.25 * Math.abs(v))));
  }
  mesh.head = HEAD_NONE;
  mesh.grid(4, 24, (u, v) => {
    const a = v * Math.PI;
    const r = 0.2 + 0.025 * Math.sin(u * Math.PI);
    return [r * Math.cos(a), -1.63 + 0.17 * u, r * Math.sin(a)];
  }, () => [0.85, 0.15, 0.28]);
  return mesh.finish();
}
