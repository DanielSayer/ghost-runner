import type { Point, Run } from "./recording";

export function sample(run: Run, key: "t" | "d", value: number): Point {
  const p = run.points;
  let l = 0,
    r = p.length - 1;
  // Preserve real fix bounds. Hold the endpoints on the session clock.
  if (value <= p[0][key])
    return { ...p[0], t: key === "t" ? Math.max(0, value) : 0 };
  if (value >= p[r][key])
    return {
      ...p[r],
      t: key === "t" ? Math.min(run.duration, value) : run.duration,
    };
  while (l + 1 < r) {
    const mid = (l + r) >> 1;
    if (p[mid][key] < value) l = mid;
    else r = mid;
  }
  const a = p[l],
    b = p[r],
    f = (value - a[key]) / (b[key] - a[key]);
  const point = {
    lat: a.lat + f * (b.lat - a.lat),
    lon: a.lon + f * (b.lon - a.lon),
    d: a.d + f * (b.d - a.d),
    t: a.t + f * (b.t - a.t),
  };
  return a.hr != null && b.hr != null
    ? { ...point, hr: a.hr + f * (b.hr - a.hr) }
    : point;
}
