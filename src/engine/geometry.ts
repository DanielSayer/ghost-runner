import type { Run } from "./recording";

type Coordinate = { lat: number; lon: number };

export function offset(a: Coordinate, b: Coordinate) {
  return {
    x: (b.lon - a.lon) * 111195 * Math.cos((a.lat * Math.PI) / 180),
    y: (a.lat - b.lat) * 111195,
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
      v = offset(a, b),
      w = offset(a, p);
    const f = Math.max(
      0,
      Math.min(1, (v.x * w.x + v.y * w.y) / (v.x * v.x + v.y * v.y || 1)),
    );
    const dist = a.d + f * (b.d - a.d),
      miss = Math.hypot(w.x - v.x * f, w.y - v.y * f);
    const cost = miss + Math.abs(dist - expected) * 0.12;
    if (cost < score) {
      score = cost;
      error = miss;
      d = dist;
    }
  }
  return { d, error };
}
