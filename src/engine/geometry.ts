import type { Run } from "./recording";

type Coordinate = { lat: number; lon: number };

const longitudeScale = (lat: number) => Math.cos((lat * Math.PI) / 180);
const east = (a: Coordinate, b: Coordinate, scale: number) =>
  (b.lon - a.lon) * 111195 * scale;
const north = (a: Coordinate, b: Coordinate) => (a.lat - b.lat) * 111195;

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

export function projectNear(
  p: Coordinate,
  expected: number,
  ghost: Run,
  from: number,
  to: number,
) {
  let score = Infinity,
    d = expected,
    error = Infinity;
  const pts = ghost.points;
  let l = 0,
    r = pts.length - 1;
  while (l + 1 < r) {
    const m = (l + r) >> 1;
    if (pts[m].d < from) l = m;
    else r = m;
  }
  for (let i = l; i < pts.length - 1 && pts[i].d <= to; i++) {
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
    const dist = a.d + f * (b.d - a.d),
      miss = Math.hypot(wx - vx * f, wy - vy * f);
    const cost = miss + Math.abs(dist - expected) * 0.12;
    if (cost < score) {
      score = cost;
      error = miss;
      d = dist;
    }
  }
  return { d, error };
}
