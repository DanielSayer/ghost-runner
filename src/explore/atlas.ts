import type { Run, Point } from "../engine/recording";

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
const blank = (): Box => [Infinity, Infinity, -Infinity, -Infinity];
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
type Track = { bounds: Box; blocks: Box[]; gaps: Set<number> };
const cache = new WeakMap<Point[], Track>();
export type Atlas = {
  tracks: Map<Run, Track>;
  bounds: Box;
  order?: Map<Run, number>;
  comparison?: Set<Run>;
};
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
const histories = new WeakMap<Run[], Atlas>();
export function* indexRuns(runs: Run[]): Generator<void, Atlas> {
  const existing = histories.get(runs);
  if (existing) return existing;
  const bounds = blank(),
    tracks = new Map<Run, Track>();
  for (const run of runs) {
    const p = run.points;
    let track = cache.get(p);
    if (!track) {
      track = { bounds: blank(), blocks: [], gaps: new Set() };
      for (let i = 1; i < p.length; i += stride) {
        const box = blank();
        let a = p[i - 1];
        const stop = Math.min(p.length, i + stride);
        for (let j = i; j < stop; j++) {
          const z = p[j];
          if (!connected(a, z)) track.gaps.add(track.blocks.length);
          else {
            if (j === i || track.gaps.has(track.blocks.length))
              include(box, a.lon, a.lat);
            if (z.lon < box[0]) box[0] = z.lon;
            if (z.lat < box[1]) box[1] = z.lat;
            if (z.lon > box[2]) box[2] = z.lon;
            if (z.lat > box[3]) box[3] = z.lat;
          }
          a = z;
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
  const result = { tracks, bounds };
  histories.set(runs, result);
  return result;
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
    for (let i = 0; i < track.blocks.length; i++) {
      const b = track.blocks[i];
      if (!overlaps(box, b)) continue;
      const p = run.points;
      for (
        let j = i * stride + 1;
        j < Math.min(p.length, (i + 1) * stride + 1);
        j++
      ) {
        const a = p[j - 1],
          z = p[j];
        if (
          (a.lon < x - radius && z.lon < x - radius) ||
          (a.lon > x + radius && z.lon > x + radius) ||
          !connected(a, z)
        )
          continue;
        // For the activity list one witness inside the tap circle suffices.
        // Resolve exact source passes only after choosing the recording.
        if (!only) {
          const v = project(0, a.lat)[1];
          const error = Math.hypot(a.lon - x, v - y);
          if (error <= radius) {
            passes[0] = { run, d: a.d, error, point: [a.lon, v] };
            break;
          }
        }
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
        if (!only) break;
      }
      if (!only && passes.length) break;
    }
    out.push(...passes);
  }
  return out.sort((a, b) => (only ? a.d - b.d : b.run.start - a.run.start));
}

type Milestones = { runs: number[]; passes: number[] };
type HistoryLine = { line: XY[]; at: Milestones };
export type Scene = {
  history?: HistoryLine[];

  lines: XY[][][];
  passLines: XY[][][];
  visible: Set<Run>;
  step: number;
};
// A path changes colour only at 1, 2, 5 and 10 visits. Keep at most
// eight indices per edge, even when thousands of runs share the path.
type Edge = {
  a: XY;
  b: XY;
  last?: Run;
  count: number;
  passes: number;
  at?: Milestones;
  mask?: number;
};
function visit(edge: Edge, run: Run, atlas: Atlas) {
  edge.passes++;
  const unique = edge.last !== run;
  if (unique) {
    edge.last = run;
    edge.count++;
  }
  if (atlas.order) {
    const at = (edge.at ??= { runs: [], passes: [] });
    if (unique && threshold(edge.count)) at.runs.push(atlas.order.get(run)!);
    if (threshold(edge.passes)) at.passes.push(atlas.order.get(run)!);
  } else if (atlas.comparison && unique)
    edge.mask = (edge.mask ?? 0) | (atlas.comparison.has(run) ? 1 : 2);
}
const threshold = (count: number) =>
  count === 1 || count === 2 || count === 5 || count === 10;
export function historyLines(scene: Scene, through: number, passes: boolean) {
  if (!scene.history) return passes ? scene.passLines : scene.lines;
  const lines: XY[][][] = [[], [], [], []];
  for (const { line, at } of scene.history) {
    const times = passes ? at.passes : at.runs;
    let i = times.length - 1;
    while (i >= 0 && times[i] > through) i--;
    if (i >= 0) lines[i].push(line);
  }
  return lines;
}
// Count each grid crossing and each distinct recording in the same traversal.
// Coarsen pathological views before allocating more native geometry.
type Layer = { box: Box; resolution: number; scene: Scene };
const recent = new WeakMap<Atlas, Layer[]>();
const contains = (a: Box, b: Box) =>
  a[0] <= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] >= b[3];
export function* paint(
  atlas: Atlas,
  box: Box,
  step: number,
): Generator<void, Scene> {
  // Draw beyond the edges so short pans keep the same native sources.
  let layers = recent.get(atlas);
  if (!layers) recent.set(atlas, (layers = []));
  let layer = layers.find(
    (l) => Math.abs(l.resolution - step) < step * 0.01 && contains(l.box, box),
  );
  if (!layer) {
    const area = pad(box, Math.min(box[2] - box[0], box[3] - box[1]) * 0.35);
    layer = {
      box: area,
      resolution: step,
      scene: yield* aggregate(atlas, area, step),
    };
    if (layers.length === 3) layers.shift();
    layers.push(layer);
  }
  const visible = new Set<Run>();
  let i = 0;
  for (const run of layer.scene.visible) {
    if (++i % 64 === 0) yield;
    const track = atlas.tracks.get(run)!;
    if (!overlaps(track.bounds, box)) continue;
    if (
      contains(box, track.bounds) ||
      track.blocks.some(
        (b, j) =>
          b[0] !== Infinity &&
          overlaps(b, box) &&
          (contains(box, b) ||
            intersects(
              run,
              0,
              run.distance,
              box,
              j * stride + 1,
              (j + 1) * stride,
            )),
      )
    )
      visible.add(run);
  }
  return { ...layer.scene, visible };
}
function* aggregate(
  atlas: Atlas,
  box: Box,
  step: number,
): Generator<void, Scene> {
  const edges = new Map<number, Edge>(),
    visible = new Set<Run>();
  const cols = Math.ceil((box[2] - box[0]) / step) + 2;
  const nodes = new Map<number, XY>();
  const whole: XY = [0, 1];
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
      // Whole blocks need neither per-edge clipping nor gap checks. Sample
      // by travelled distance, always retaining block and viewport boundaries.
      const full =
        !track.gaps.has(i) &&
        b[0] >= box[0] &&
        b[1] >= box[1] &&
        b[2] <= box[2] &&
        b[3] <= box[3];
      const spacing = full
        ? step * 50000 * Math.cos((p[end].lat * Math.PI) / 180)
        : 0;
      for (let j = i * stride + 1; j <= end; j++) {
        const first = j - 1,
          a = p[first];
        if (full) while (j < end && p[j].d - a.d < spacing) j++;
        const z = p[j];
        if (!full && !connected(a, z)) continue;
        const x = a.lon,
          y = project(0, a.lat)[1],
          dx = z.lon - x,
          dy = project(0, z.lat)[1] - y;
        const range = full ? whole : clip(x, y, dx, dy, box);
        if (!range) continue;
        visible.add(run);
        const [lo, hi] = range,
          n = Math.max(
            1,
            Math.ceil(
              ((hi - lo) * Math.max(Math.abs(dx), Math.abs(dy))) / step,
            ),
          );
        if (last !== first) previous = -1;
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
            let edge = edges.get(key);
            if (!edge) {
              edge = {
                a: nodes.get(previous)!,
                b: nodes.get(id)!,
                count: 0,
                passes: 0,
              };
              edges.set(key, edge);
            }
            visit(edge, run, atlas);
            if (edges.size > 6000)
              return yield* aggregate(atlas, box, step * 2);
          }
          previous = id;
        }
      }
    }
  }
  const lines: XY[][][] = [[], [], [], []];
  const passLines: XY[][][] = [[], [], [], []];
  const band = (count: number) =>
    count >= 10 ? 3 : count >= 5 ? 2 : count >= 2 ? 1 : 0;
  const history: HistoryLine[] | undefined = atlas.order ? [] : undefined;
  function add(edge: Edge) {
    const line = [edge.a, edge.b];
    lines[edge.mask ? edge.mask - 1 : band(edge.count)].push(line);
    passLines[band(edge.passes)].push(line);
    if (edge.at) history!.push({ line, at: edge.at });
  }
  for (const edge of edges.values()) add(edge);
  // Collapsed routes still need a tappable mark at continental zoom.
  const dots = new Map<number, Edge>();
  for (const run of visible) {
    const [x, y, r, t] = atlas.tracks.get(run)!.bounds;
    if (r - x >= step || t - y >= step) continue;
    const id =
      Math.round((x - box[0]) / step) + cols * Math.round((y - box[1]) / step);
    let dot = dots.get(id);
    if (!dot) {
      dot = { a: [x, y], b: [x + step / 2, y], count: 0, passes: 0 };
      dots.set(id, dot);
    }
    visit(dot, run, atlas);
    if (dots.size + edges.size > 6000)
      return yield* aggregate(atlas, box, step * 2);
  }
  for (const dot of dots.values()) add(dot);
  return { lines, passLines, visible, step, history };
}

export function intersects(
  run: Run,
  from: number,
  to: number,
  box: Box,
  first = 1,
  last = run.points.length - 1,
) {
  const p = run.points;
  for (let i = first; i < p.length && i <= last; i++) {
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
