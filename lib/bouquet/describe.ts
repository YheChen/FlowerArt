import { GREENS, getColor, getFlower } from "./catalog";
import type { Bouquet } from "./types";

function joinList(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "A bouquet of 3 red roses and 2 white lilies, with fern". */
export function describeBouquet(bouquet: Pick<Bouquet, "stems" | "greens">): string {
  if (bouquet.stems.length === 0) return "An empty bouquet";

  const groups = new Map<string, { count: number; one: string; many: string }>();
  for (const stem of bouquet.stems) {
    const key = `${stem.f}:${stem.c}`;
    const group = groups.get(key);
    if (group) {
      group.count++;
      continue;
    }
    const flower = getFlower(stem.f);
    const color = getColor(stem.c);
    groups.set(key, { count: 1, one: `${color.name} ${flower.name}`, many: `${color.name} ${flower.plural}` });
  }

  // Array.sort is stable, so equal counts keep the order in which they were picked.
  const ordered = [...groups.values()].sort((a, b) => b.count - a.count);
  const parts: string[] = [];
  for (const group of ordered) parts.push(`${group.count} ${group.count === 1 ? group.one : group.many}`);

  const greens: string[] = [];
  for (const green of GREENS) if (bouquet.greens.includes(green.key)) greens.push(green.name);

  const tail = greens.length > 0 ? `, with ${joinList(greens)}` : "";
  return `A bouquet of ${joinList(parts)}${tail}`;
}
