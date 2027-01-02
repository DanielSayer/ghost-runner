import type { Run } from "./recording";

export type Coordinate = { lat: number; lon: number };

// Allow for GPS error as well as movement between observations.
export function maxProgress(seconds: number) {
  return Math.min(250, 12 + 9 * seconds);
}

const longitudeScale = (lat: number) => Math.cos((lat * Math.PI) / 180);
const east = (a: Coordinate, b: Coordinate, scale: number) =>
  (b.lon - a.lon) * 111195 * scale;
const north = (a: Coordinate, b: Coordinate) => (a.lat - b.lat) * 111195;

// Squared sine of half the central angle, including across the date line.
export function haversine(a: Coordinate, b: Coordinate) {
  const rad = Math.PI / 180;
  return (
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((a.lon - b.lon) * rad) / 2) ** 2
  );
}

export function offset(a: Coordinate, b: Coordinate) {
  return {
    x: east(a, b, longitudeScale(a.lat)),
    y: north(a, b),
  };
}
export function metres(a: Coordinate, b: Coordinate) {
  const { x, y } = offset(a, b);
  return Math.hypot(x, y);
}

// Progress error costs less than sideways error, so GPS distance drift can slide
// along the route.
export const progressCost = 0.12;

// The nearest point of segment i to p, as distance along the trace and metres away.
export function projectSegment(p: Coordinate, pts: Run["points"], i: number) {
  const a = pts[i],
    b = pts[i + 1],
    scale = longitudeScale(a.lat),
    vx = east(a, b, scale),
    vy = north(a, b),
    wx = east(a, p, scale),
    wy = north(a, p);
  const f = Math.max(
    0,
    Math.min(1, (vx * wx + vy * wy) / (vx * vx + vy * vy || 1)),
  );
  return {
    d: a.d + f * (b.d - a.d),
    error: Math.hypot(wx - vx * f, wy - vy * f),
  };
}

// The last point short of a distance, or the first point.
export function pointBefore(pts: Run["points"], d: number) {
  let l = 0,
    r = pts.length - 1;
  while (l + 1 < r) {
    const m = (l + r) >> 1;
    if (pts[m].d < d) l = m;
    else r = m;
  }
  return l;
}

// Search outwards from the expected distance. Progress error alone rules out
// everything beyond the point where it costs more than the best hit, so the
// result is the same as scanning the whole window. The first segment wins ties.
export function projectNear(
  p: Coordinate,
  expected: number,
  ghost: Run,
  from: number,
  to: number,
) {
  const pts = ghost.points;
  const first = pointBefore(pts, from);
  let score = Infinity,
    best = -1,
    d = expected,
    error = Infinity;
  function visit(i: number) {
    const hit = projectSegment(p, pts, i);
    const cost = hit.error + Math.abs(hit.d - expected) * progressCost;
    if (cost < score || (cost === score && i < best)) {
      score = cost;
      best = i;
      ({ d, error } = hit);
    }
  }
  // Allow for rounding in the bound.
  const beyond = (gap: number) => gap * progressCost > score + 1e-6;
  const middle = Math.max(first, pointBefore(pts, Math.min(expected, to)));
  for (let i = middle; i < pts.length - 1 && pts[i].d <= to; i++) {
    if (beyond(pts[i].d - expected)) break;
    visit(i);
  }
  for (let i = middle - 1; i >= first; i--) {
    if (beyond(expected - pts[i + 1].d)) break;
    if (pts[i].d <= to) visit(i);
  }
  return { d, error };
}
