import { offset, sample, type Point, type Run } from "./race";

// Absolute source GPS metres.
export type Span = { from: number; to: number };
// Start and end are source elapsed seconds.
export type Match = Span & { start: number; end: number; uncertain: boolean };

type Flat = { x: number; y: number; d: number; t: number };
type Vector = { x: number; y: number };
// Evenly spaced geometry without standing jitter. s is its own arc length and
// lo/hi are the source fixes either side of each node.
type Path = {
  x: number[];
  y: number[];
  d: number[];
  s: number[];
  lo: number[];
  hi: number[];
  ahead: Vector[];
  along: Vector[];
};
type Gate = Vector & { heading: Vector };

const MIN_LENGTH = 100;
const THIN = 8;
const STEP = 10;
// Nodes searched either side of current progress, 100-200 m of route.
const BEAM = 20;
const MAX_GAP = 10;
const REST_RADIUS = 6;
const EPS = 1e-6;

const apart = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

function flatten(points: Point[], origin: Point): Flat[] {
  return points.map((p) => {
    // offset scales longitude by its first argument, so every point shares it.
    const { x, y } = offset(origin, p);
    return { x, y, d: p.d, t: p.t };
  });
}

// First index whose value reaches the target, or the last index.
function reach(values: ArrayLike<number>, target: number) {
  let l = 0,
    r = values.length - 1;
  while (l < r) {
    const mid = (l + r) >> 1;
    if (values[mid] < target) l = mid + 1;
    else r = mid;
  }
  return l;
}

function spike(fixes: Flat[], i: number) {
  const a = fixes[i - 1],
    p = fixes[i],
    b = fixes[i + 1];
  if (!a || !b) return false;
  const into = apart(a, p),
    out = apart(p, b);
  return (
    into > 12 * (p.t - a.t) && out > 12 * (b.t - p.t) && apart(a, b) < into / 2
  );
}

function direction(path: Path, j: number, back: number, forward: number) {
  let a = j,
    b = j;
  while (a > 0 && path.s[j] - path.s[a] < back) a--;
  while (b < path.s.length - 1 && path.s[b] - path.s[j] < forward) b++;
  const x = path.x[b] - path.x[a],
    y = path.y[b] - path.y[a],
    size = Math.hypot(x, y) || 1;
  return { x: x / size, y: y / size };
}

function trace(fixes: Flat[]): Path {
  const path: Path = {
    x: [fixes[0].x],
    y: [fixes[0].y],
    d: [fixes[0].d],
    s: [0],
    lo: [0],
    hi: [0],
    ahead: [],
    along: [],
  };
  let kept = 0,
    s = 0;
  for (let i = 1; i < fixes.length; i++) {
    const a = fixes[kept],
      b = fixes[i],
      length = apart(a, b);
    if (length < (i === fixes.length - 1 ? EPS : THIN) || spike(fixes, i))
      continue;
    // A corrupt fix can jump continents. Never expand a missing leg into
    // millions of synthetic samples. Missing coverage is checked separately.
    const n = Math.min(50, Math.ceil(length / STEP));
    for (let k = 1; k <= n; k++) {
      const f = k / n;
      path.x.push(a.x + f * (b.x - a.x));
      path.y.push(a.y + f * (b.y - a.y));
      path.d.push(a.d + f * (b.d - a.d));
      path.s.push(s + f * length);
      path.lo.push(kept);
      path.hi.push(i);
    }
    s += length;
    kept = i;
  }
  for (let j = 0; j < path.s.length; j++) {
    path.ahead.push(direction(path, j, 0, 15));
    path.along.push(direction(path, j, 10, 10));
  }
  return path;
}

function arcAt(path: Path, d: number) {
  const r = reach(path.d, d);
  if (!r || d >= path.d[r]) return path.s[r];
  const f = (d - path.d[r - 1]) / (path.d[r] - path.d[r - 1]);
  return path.s[r - 1] + f * (path.s[r] - path.s[r - 1]);
}

// Length between two source distances, averaged over neighbours so GPS noise
// does not lengthen it. The same ends treatment keeps two paths comparable.
function smoothLength(path: Path, from: Flat, to: Flat) {
  const points: Vector[] = [from];
  for (
    let j = reach(path.d, from.d);
    j < path.d.length && path.d[j] < to.d;
    j++
  )
    if (path.d[j] > from.d) points.push({ x: path.x[j], y: path.y[j] });
  points.push(to);
  let total = 0,
    before = points[0];
  for (let i = 1; i < points.length; i++) {
    const side = Math.min(2, i, points.length - 1 - i);
    let x = 0,
      y = 0;
    for (let k = i - side; k <= i + side; k++) {
      x += points[k].x;
      y += points[k].y;
    }
    const mean = { x: x / (side * 2 + 1), y: y / (side * 2 + 1) };
    total += apart(before, mean);
    before = mean;
  }
  return total;
}

// Where the recording passes a gate in its direction near node j. A runner who
// turns or stops just short gets the closest recorded point instead.
function cross(
  fixes: Flat[],
  path: Path,
  j: number,
  gate: Gate,
  tolerance: number,
  shortfall: number,
) {
  let l = j,
    r = j;
  const reachable = tolerance + 15;
  while (l > 0 && path.s[j] - path.s[l] < reachable) l--;
  while (r < path.s.length - 1 && path.s[r] - path.s[j] < reachable) r++;
  const { heading: h } = gate;
  let crossing: number | undefined,
    lateral = Infinity,
    closest: number | undefined,
    score = Infinity,
    miss = tolerance;
  for (let i = path.lo[l]; i < path.hi[r]; i++) {
    const a = fixes[i],
      b = fixes[i + 1],
      ax = a.x - gate.x,
      ay = a.y - gate.y,
      vx = b.x - a.x,
      vy = b.y - a.y;
    const before = ax * h.x + ay * h.y,
      after = before + vx * h.x + vy * h.y;
    if (before <= 0 && after >= 0 && after > before) {
      const f = -before / (after - before),
        side = Math.hypot(ax + f * vx, ay + f * vy),
        d = a.d + f * (b.d - a.d),
        cost = side + Math.abs(d - path.d[j]) * 0.25;
      if (side <= tolerance && cost < score) {
        score = cost;
        crossing = d;
        lateral = side;
      }
    }
    const f = Math.max(
      0,
      Math.min(1, -(ax * vx + ay * vy) / (vx * vx + vy * vy || 1)),
    );
    const x = ax + f * vx,
      y = ay + f * vy,
      error = Math.hypot(x, y);
    if (error < miss && Math.abs(x * h.x + y * h.y) <= shortfall) {
      miss = error;
      closest = a.d + f * (b.d - a.d);
    }
  }
  if (crossing != null) return { d: crossing, estimated: lateral > 15 };
  if (closest != null) return { d: closest, estimated: miss > 5 };
}

// Ordered alignment of the whole span from one start node. Returns the finish
// node, or nothing when either path leaves the other or runs the wrong way.
function follow(route: Path, path: Path, first: number, tolerance: number) {
  const rows = route.s.length,
    nodes = path.s.length,
    width = BEAM * 2 + 1;
  const steps = new Uint8Array(rows * width),
    offsets = new Int32Array(rows);
  const miss = (i: number, j: number) =>
    Math.hypot(route.x[i] - path.x[j], route.y[i] - path.y[j]);
  const agree = (i: number, j: number) =>
    route.along[i].x * path.along[j].x + route.along[i].y * path.along[j].y;
  let previous = new Float64Array(width),
    current = new Float64Array(width),
    best = first;
  for (let i = 0; i < rows; i++) {
    const from = Math.max(first, best - BEAM),
      to = Math.min(nodes - 1, best + BEAM),
      shift = i ? from - offsets[i - 1] : 0;
    offsets[i] = from;
    current.fill(Infinity);
    let nearest = Infinity,
      lowest = Infinity;
    for (let j = from; j <= to; j++) {
      const k = j - from,
        error = miss(i, j);
      nearest = Math.min(nearest, error);
      // Small charges for standing still on one path stop alignments collapsing.
      const both = i ? (previous[k + shift - 1] ?? Infinity) : Infinity,
        routeOnly = i ? (previous[k + shift] ?? Infinity) + 10 : Infinity,
        pathOnly = k ? current[k - 1] + 10 : Infinity;
      let cost = i || j > first ? both : 0,
        step = 0;
      if (routeOnly < cost) {
        cost = routeOnly;
        step = 1;
      }
      if (pathOnly < cost) {
        cost = pathOnly;
        step = 2;
      }
      current[k] = cost + error * error + 100 * (1 - agree(i, j));
      steps[i * width + k] = step;
      if (current[k] < lowest) {
        lowest = current[k];
        best = j;
      }
    }
    if (nearest > tolerance * 2) return;
    [previous, current] = [current, previous];
  }
  const finish = best,
    length = route.s[rows - 1];
  let i = rows - 1,
    j = finish,
    bad = 0,
    streak = 0,
    reversed = 0;
  while (i || j > first) {
    const step = steps[i * width + j - offsets[i]],
      ni = step === 2 ? i : i - 1,
      nj = step === 1 ? j : j - 1;
    const error = miss(i, j),
      moved = (route.s[i] - route.s[ni] + path.s[j] - path.s[nj]) / 2;
    if (error > tolerance * 2) return;
    if (error > tolerance) {
      bad += moved;
      streak += moved;
      if (streak > 50) return;
    } else streak = 0;
    if (agree(i, j) < 0) reversed += moved;
    i = ni;
    j = nj;
  }
  if (bad > Math.max(15, length * 0.05) || reversed > length * 0.2) return;
  return finish;
}

// Interpolated arrival at a source distance, using recorded fixes only.
function arrival(run: Run, distances: number[], d: number) {
  const r = reach(distances, d),
    b = run.points[r];
  if (!r || d >= b.d) return b.t;
  const a = run.points[r - 1];
  return a.t + ((d - a.d) / (b.d - a.d)) * (b.t - a.t);
}

function wildlyMissing(fixes: Flat[], effort: Span, length: number) {
  let missing = 0;
  for (let i = 1; i < fixes.length; i++) {
    const a = fixes[i - 1],
      b = fixes[i];
    if (b.d <= effort.from) continue;
    if (a.d >= effort.to) break;
    const jump = b.d - a.d;
    if (spike(fixes, i) || spike(fixes, i - 1)) continue;
    if (jump > Math.min(250, Math.max(50, length / 2))) return true;
    if (jump > 100) missing += jump;
  }
  return missing > length / 2;
}

function sameRecording(a: Run, b: Run) {
  return (
    a === b ||
    (a.start === b.start &&
      a.points.length === b.points.length &&
      a.points.every((p, i) => {
        const q = b.points[i];
        return p.lat === q.lat && p.lon === q.lon && p.t === q.t;
      }))
  );
}

/** Every traversal of the reference span, in time order. */
export function findEfforts(
  reference: Run,
  span: Span,
  activity: Run,
): Match[] {
  const length = span.to - span.from;
  if (!(
    span.from >= 0 &&
    span.to <= reference.distance + EPS &&
    length >= MIN_LENGTH - EPS
  ))
    return [];
  const tolerance = Math.min(25, Math.max(18, length * 0.1)),
    shortfall = Math.min(tolerance, Math.max(12, length * 0.05));
  const origin = sample(reference, "d", span.from);
  const fixes = flatten(activity.points, origin);
  const place = (d: number) => flatten([sample(activity, "d", d)], origin)[0];
  const same = sameRecording(reference, activity);

  if (
    !same &&
    !(
      fixes.some((p) => p.x >= -tolerance) &&
      fixes.some((p) => p.x <= tolerance) &&
      fixes.some((p) => p.y >= -tolerance) &&
      fixes.some((p) => p.y <= tolerance)
    )
  )
    return [];

  const stretch = flatten(
    [
      origin,
      ...reference.points.filter((p) => p.d > span.from && p.d < span.to),
      sample(reference, "d", span.to),
    ],
    origin,
  );
  const route = trace(stretch);
  const path = trace(fixes);
  const last = route.s.length - 1,
    routeLength = smoothLength(route, stretch[0], stretch[stretch.length - 1]);
  const entry: Gate = {
      x: route.x[0],
      y: route.y[0],
      heading: route.ahead[0],
    },
    exit: Gate = {
      x: route.x[last],
      y: route.y[last],
      heading: direction(route, last, 15, 0),
    };

  type Effort = Span & {
    s0: number;
    s1: number;
    marked?: boolean;
    estimated?: boolean;
  };
  const found: Effort[] = [];
  function attempt(centre: number) {
    const startGate = cross(fixes, path, centre, entry, tolerance, shortfall);
    if (!startGate) return;
    const from = startGate.d;
    const s0 = arcAt(path, from);
    if (path.s[path.s.length - 1] - s0 < routeLength * 0.6) return;
    const finish = follow(route, path, reach(path.d, from), tolerance);
    if (finish == null) return;
    const endGate = cross(fixes, path, finish, exit, tolerance, shortfall);
    if (!endGate || endGate.d <= from) return;
    const to = endGate.d;
    const s1 = arcAt(path, to),
      ratio = smoothLength(path, place(from), place(to)) / routeLength;
    if (ratio < 0.82 || ratio > 1.3) return;
    if (wildlyMissing(fixes, { from, to }, length)) return;
    found.push({
      from,
      to,
      s0,
      s1,
      estimated: startGate.estimated || endGate.estimated,
    });
  }
  // One attempt per pass through the start in the right direction.
  let centre = -1,
    nearest = Infinity;
  for (let j = 0; j <= path.s.length; j++) {
    const error =
      j < path.s.length
        ? Math.hypot(path.x[j] - entry.x, path.y[j] - entry.y)
        : Infinity;
    if (
      error <= tolerance &&
      path.ahead[j].x * entry.heading.x + path.ahead[j].y * entry.heading.y > 0
    ) {
      if (error < nearest) {
        nearest = error;
        centre = j;
      }
    } else if (centre >= 0) {
      attempt(centre);
      centre = -1;
      nearest = Infinity;
    }
  }

  // Real efforts never share a start or a finish. Keep the tightest of any
  // that do, such as a false start, and always the marked effort itself.
  const separate = Math.min(50, length / 4);
  const efforts: Effort[] = same
    ? [
        {
          ...span,
          s0: arcAt(path, span.from),
          s1: arcAt(path, span.to),
          marked: true,
        },
      ]
    : [];
  found.sort((a, b) => a.s1 - a.s0 - (b.s1 - b.s0));
  for (const e of found)
    if (
      !efforts.some(
        (k) =>
          Math.abs(k.s0 - e.s0) < separate || Math.abs(k.s1 - e.s1) < separate,
      )
    )
      efforts.push(e);

  // A lap finish and the next lap start are one crossing, even when GPS drift
  // leaves the marked loop slightly open.
  const closing = Math.min(10, length * 0.03);
  for (const a of efforts)
    for (const b of efforts) {
      if (a === b || Math.abs(a.s1 - b.s0) > closing) continue;
      const shared = a.marked ? a.to : b.marked ? b.from : (a.to + b.from) / 2;
      a.to = b.from = shared;
    }

  const distances = activity.points.map((p) => p.d);
  const final = fixes[fixes.length - 1];
  // Standing at the line belongs to neither side: start on departure and finish
  // on arrival. Marked ends keep their exact distance, so only fixes there count.
  function settle(d: number, side: 1 | -1, marked?: boolean) {
    const t = arrival(activity, distances, d),
      line = place(d);
    let i = reach(distances, d);
    if (side < 0 && fixes[i].d >= d) i--;
    let rest: Flat | undefined;
    for (; i >= 0 && i < fixes.length; i += side) {
      const moved = marked
        ? Math.abs(fixes[i].d - d) / 0.5
        : apart(fixes[i], line) / REST_RADIUS;
      // Jitter can briefly leave the radius without the runner moving off.
      if (moved > 2) break;
      if (moved <= 1) rest = fixes[i];
    }
    return rest && Math.abs(rest.t - t) > MAX_GAP
      ? { d: marked ? d : rest.d, t: rest.t }
      : { d, t };
  }
  return efforts
    .map((e) => {
      const a = settle(e.from, 1, e.marked),
        b = settle(e.to, -1, e.marked);
      let uncertain =
        !!e.estimated ||
        (e.marked === true && wildlyMissing(fixes, e, length)) ||
        (a.t <= fixes[0].t && fixes[0].t > MAX_GAP) ||
        (b.t >= final.t && activity.duration - final.t > MAX_GAP);
      for (let i = 1; i < fixes.length && !uncertain; i++)
        uncertain =
          fixes[i].t - fixes[i - 1].t > MAX_GAP &&
          fixes[i].t > a.t + EPS &&
          fixes[i - 1].t < b.t - EPS;
      return { from: a.d, to: b.d, start: a.t, end: b.t, uncertain };
    })
    .filter((e) => e.end > e.start && e.to > e.from)
    .sort((a, b) => a.start - b.start);
}
