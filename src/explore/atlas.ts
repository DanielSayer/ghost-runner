import type { Run, Point } from "../engine/race";

export type XY = [number, number];
export type Box = [number, number, number, number];
export const project = (lon: number, lat: number): XY => [
  lon,
  (180 / Math.PI) * Math.asinh(Math.tan((lat * Math.PI) / 180)),
];
export const geographic = ([x, y]: XY): XY => [
  x,
  (180 / Math.PI) * Math.atan(Math.sinh((y * Math.PI) / 180)),
];
export const blank = (): Box => [Infinity, Infinity, -Infinity, -Infinity];
function include(b: Box, x: number, y: number) {
  b[0] = Math.min(b[0], x);
  b[1] = Math.min(b[1], y);
  b[2] = Math.max(b[2], x);
  b[3] = Math.max(b[3], y);
}
export function overlaps(a: Box, b: Box) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}
export function pad(b: Box, d: number): Box {
  return [b[0] - d, b[1] - d, b[2] + d, b[3] + d];
}
const stride = 32;
type Track = { bounds: Box; blocks: Box[] };
const cache = new WeakMap<Point[], Track>();
export type Atlas = { tracks: Map<Run, Track>; bounds: Box };
function valid(p: Point) {
  return Math.abs(p.lat) <= 85.05 && Math.abs(p.lon) <= 180;
}
function connected(a: Point, b: Point) {
  return (
    valid(a) &&
    valid(b) &&
    Math.abs(a.lon - b.lon) < 180 &&
    b.d - a.d <= 500 &&
    b.t - a.t <= 120
  );
}
// Store bounds only, sharing the library's immutable arrays across renames.
export function* indexRuns(runs: Run[]): Generator<void, Atlas> {
  const bounds = blank(),
    tracks = new Map<Run, Track>();
  for (const run of runs) {
    const p = run.points;
    let track = cache.get(p);
    if (!track) {
      track = { bounds: blank(), blocks: [] };
      for (let i = 1; i < p.length; i += stride) {
        const box = blank();
        for (let j = i; j < Math.min(p.length, i + stride); j++) {
          if (!connected(p[j - 1], p[j])) continue;
          include(box, p[j - 1].lon, p[j - 1].lat);
          include(box, p[j].lon, p[j].lat);
        }
        if (box[0] !== Infinity) {
          box[1] = project(0, box[1])[1];
          box[3] = project(0, box[3])[1];
          include(track.bounds, box[0], box[1]);
          include(track.bounds, box[2], box[3]);
        }
        track.blocks.push(box);
        if (track.blocks.length % 64 === 0) yield;
      }
      cache.set(p, track);
    }
    if (track.bounds[0] !== Infinity) {
      tracks.set(run, track);
      include(bounds, track.bounds[0], track.bounds[1]);
      include(bounds, track.bounds[2], track.bounds[3]);
    }
    yield;
  }
  return { tracks, bounds };
}

// Liang-Barsky clipping also catches long edges crossing a small viewport.
function clip(
  x: number,
  y: number,
  dx: number,
  dy: number,
  b: Box,
): XY | undefined {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 2; i++) {
    const v = i ? y : x,
      d = i ? dy : dx;
    if (!d) {
      if (v < b[i] || v > b[i + 2]) return;
      continue;
    }
    const a = (b[i] - v) / d,
      z = (b[i + 2] - v) / d;
    lo = Math.max(lo, Math.min(a, z));
    hi = Math.min(hi, Math.max(a, z));
    if (lo > hi) return;
  }
  return [lo, hi];
}
export type Hit = { run: Run; d: number; error: number; point: XY };
export function hits(atlas: Atlas, [x, y]: XY, radius: number, only?: Run) {
  const box = pad([x, y, x, y], radius),
    out: Hit[] = [];
  for (const [run, track] of atlas.tracks) {
    if ((only && run !== only) || !overlaps(box, track.bounds)) continue;
    const passes: Hit[] = [];
    let last = -Infinity;
    track.blocks.forEach((b, i) => {
      if (!overlaps(box, b)) return;
      const p = run.points;
      for (
        let j = i * stride + 1;
        j < Math.min(p.length, (i + 1) * stride + 1);
        j++
      ) {
        const a = p[j - 1],
          z = p[j];
        if (!connected(a, z)) continue;
        const [u, v] = project(a.lon, a.lat),
          dx = z.lon - u,
          dy = project(z.lon, z.lat)[1] - v;
        const f = Math.max(
          0,
          Math.min(1, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy || 1)),
        );
        const point: XY = [u + dx * f, v + dy * f],
          error = Math.hypot(point[0] - x, point[1] - y);
        if (error > radius) continue;
        const hit = { run, d: a.d + f * (z.d - a.d), error, point };
        if (!passes.length || (only && j > last + 1)) passes.push(hit);
        else if (error < passes[passes.length - 1].error)
          passes[passes.length - 1] = hit;
        last = j;
      }
    });
    out.push(...passes);
  }
  return out.sort((a, b) => a.error - b.error || b.run.start - a.run.start);
}

export type Scene = { lines: XY[][][]; visible: Set<Run>; step: number };
type Edge = { a: XY; b: XY; last: Run; count: number };
// Each undirected grid edge counts an activity once, even on repeated laps.
// Coarsen pathological views before allocating more native geometry.
export function* paint(
  atlas: Atlas,
  box: Box,
  step: number,
): Generator<void, Scene> {
  const edges = new Map<number, Edge>(),
    visible = new Set<Run>();
  const cols = Math.ceil((box[2] - box[0]) / step) + 2;
  const nodes = new Map<number, XY>();
  let work = 0;
  for (const [run, track] of atlas.tracks) {
    if (!overlaps(track.bounds, box)) continue;
    const p = run.points;
    let previous = -1,
      last = -1;
    for (let i = 0; i < track.blocks.length; i++) {
      const b = track.blocks[i];
      if (!overlaps(b, box)) continue;
      if (++work % 24 === 0) yield;
      const end = Math.min(p.length - 1, (i + 1) * stride);
      for (let j = i * stride + 1; j <= end; j++) {
        const a = p[j - 1],
          z = p[j];
        if (!connected(a, z)) continue;
        const x = a.lon,
          y = project(0, a.lat)[1],
          dx = z.lon - x,
          dy = project(0, z.lat)[1] - y;
        const range = clip(x, y, dx, dy, box);
        if (!range) continue;
        visible.add(run);
        const [lo, hi] = range,
          n = Math.max(
            1,
            Math.ceil(
              ((hi - lo) * Math.max(Math.abs(dx), Math.abs(dy))) / step,
            ),
          );
        if (last !== j - 1) previous = -1;
        last = j;
        for (let k = previous < 0 ? 0 : 1; k <= n; k++) {
          const t = lo + ((hi - lo) * k) / n,
            u = x + t * dx,
            v = y + t * dy;
          const id =
            Math.round((u - box[0]) / step) +
            cols * Math.round((v - box[1]) / step);
          if (previous === id) continue;
          if (!nodes.has(id)) nodes.set(id, [u, v]);
          if (previous >= 0) {
            const key = Math.min(previous, id) * 1e7 + Math.max(previous, id);
            const edge = edges.get(key);
            if (!edge)
              edges.set(key, {
                a: nodes.get(previous)!,
                b: nodes.get(id)!,
                count: 1,
                last: run,
              });
            else if (edge.last !== run) {
              edge.last = run;
              edge.count++;
            }
            if (edges.size > 6000) return yield* paint(atlas, box, step * 2);
          }
          previous = id;
        }
      }
    }
  }
  const lines: XY[][][] = [[], [], [], []];
  for (const { a, b, count } of edges.values())
    lines[count >= 10 ? 3 : count >= 5 ? 2 : count >= 2 ? 1 : 0].push([a, b]);
  // A short route at continental zoom still gets a tappable mark.
  for (const [run, track] of atlas.tracks) {
    const [x, y, r, t] = track.bounds;
    if (visible.has(run) && r - x < step && t - y < step) {
      const id =
        Math.round((x - box[0]) / step) +
        cols * Math.round((y - box[1]) / step);
      if (nodes.delete(id))
        lines[0].push([
          [x, y],
          [x + step / 2, y],
        ]);
    }
  }
  return { lines, visible, step };
}

export function intersects(run: Run, from: number, to: number, box: Box) {
  const p = run.points;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i];
    if (a.d > to) break;
    if (b.d < from || !connected(a, b)) continue;
    const y = project(0, a.lat)[1],
      r = clip(a.lon, y, b.lon - a.lon, project(0, b.lat)[1] - y, box);
    if (r && a.d + r[1] * (b.d - a.d) >= from && a.d + r[0] * (b.d - a.d) <= to)
      return true;
  }
  return false;
}
