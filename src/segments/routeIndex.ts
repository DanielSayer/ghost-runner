import { offset, Point, Run, sample } from "../engine/race";
export const stride = 20;
type Bounds = { south: number; north: number; west: number; east: number };
// The closest approach of one pass along a recording.
export type Pass = { d: number; error: number };

export function separation(a: Point, b: Point) {
  const { x, y } = offset(a, b);
  return Math.hypot(x, y);
}

// Index coarse anchors once. The full-resolution matcher must still verify
// both suggestions and saved segments, including their direction of travel.
function build(run: Run) {
  const cells = new Map<number, Point[]>();
  const points: Point[] = [];
  const bounds = {
    south: Infinity,
    north: -Infinity,
    west: Infinity,
    east: -Infinity,
  };
  const scale = Math.cos((run.points[0].lat * Math.PI) / 180);
  const row = (p: { lat: number }) => Math.floor((p.lat * 111195) / 40);
  const column = (p: { lon: number }) =>
    Math.floor((p.lon * 111195 * scale) / 40);
  const key = (x: number, y: number) => x * 2 ** 22 + y;
  for (let d = 0; d < run.distance; d += stride) {
    const p = sample(run, "d", d);
    points.push(p);
    bounds.south = Math.min(bounds.south, p.lat);
    bounds.north = Math.max(bounds.north, p.lat);
    bounds.west = Math.min(bounds.west, p.lon);
    bounds.east = Math.max(bounds.east, p.lon);
    const k = key(row(p), column(p));
    const group = cells.get(k);
    if (group) group.push(p);
    else cells.set(k, [p]);
  }
  // Within at least 40 m, a cheap way to rule an activity out.
  function visits(p: Point) {
    const x = row(p),
      y = column(p);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        if (cells.has(key(i, j))) return true;
    return false;
  }
  function passes(p: Point): Pass[] {
    const x = row(p),
      y = column(p),
      close: Pass[] = [];
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const a of cells.get(key(i, j)) ?? []) {
          const error = separation(a, p);
          if (error < 24) close.push({ d: a.d, error });
        }
    close.sort((a, b) => a.d - b.d);
    const found: Pass[] = [];
    let last = -Infinity;
    for (const a of close) {
      if (a.d - last > stride * 2) found.push(a);
      else if (a.error < found[found.length - 1].error)
        found[found.length - 1] = a;
      last = a.d;
    }
    return found;
  }
  // Evaluate both boxes in this index's grid. visits() searches one cell beyond each edge.
  function overlaps(other: Bounds) {
    return (
      row({ lat: other.south }) <= row({ lat: bounds.north }) + 1 &&
      row({ lat: other.north }) >= row({ lat: bounds.south }) - 1 &&
      column({ lon: other.west }) <= column({ lon: bounds.east }) + 1 &&
      column({ lon: other.east }) >= column({ lon: bounds.west }) - 1
    );
  }
  return { run, points, visits, passes, bounds, overlaps };
}
export type Index = ReturnType<typeof build>;
const indexes = new WeakMap<Run, Index>();
export function index(run: Run) {
  let found = indexes.get(run);
  if (!found) indexes.set(run, (found = build(run)));
  return found;
}
export function coverage(
  a: Index,
  b: Index,
  region: { from: number; to: number },
) {
  if (!b.overlaps(a.bounds)) return { share: 0, longest: 0 };
  let near = 0,
    total = 0,
    gap = 0,
    streak = 0,
    longest = 0;
  for (const p of a.points) {
    if (p.d < region.from || p.d > region.to) continue;
    total++;
    if (b.visits(p)) {
      near++;
      gap = 0;
      longest = Math.max(longest, ++streak);
    } else if (++gap > 5) streak = 0;
  }
  return { share: near / (total || 1), longest: longest * stride };
}
