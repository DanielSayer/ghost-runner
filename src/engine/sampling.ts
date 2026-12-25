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
  const mix = (k: "lat" | "lon" | "d" | "t") => a[k] + f * (b[k] - a[k]);
  const point = { lat: mix("lat"), lon: mix("lon"), d: mix("d"), t: mix("t") };
  return a.hr != null && b.hr != null
    ? { ...point, hr: a.hr + f * (b.hr - a.hr) }
    : point;
}
