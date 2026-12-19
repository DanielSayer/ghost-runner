export type Fix = { lat: number; lon: number; t: number };
export type Point = Fix & { d: number };
type Session = {
  start?: number;
  elapsed?: number;
  timer?: number;
  distance?: number;
};
export type Run = {
  gpsStart?: number;
  gpsEnd?: number;
  session?: Session;
  watchTime?: boolean;
  warning?: string;
  name: string;
  points: Point[];
  distance: number;
  duration: number;
  start: number;
};
export function offset(a: Fix, b: Fix) {
  return {
    x: (b.lon - a.lon) * 111195 * Math.cos((a.lat * Math.PI) / 180),
    y: (a.lat - b.lat) * 111195,
  };
}
function metres(a: Fix, b: Fix) {
  const { x, y } = offset(a, b);
  return Math.hypot(x, y);
}
export function track(name: string, fixes: Fix[], session?: Session): Run {
  const gpsStart = fixes[0]?.t,
    gpsEnd = fixes[fixes.length - 1]?.t;
  const startTime = session?.start,
    elapsed = session?.elapsed;
  const watchTime =
    startTime != null &&
    elapsed != null &&
    startTime <= gpsStart &&
    elapsed >= gpsEnd - startTime;
  const start = watchTime ? startTime : gpsStart;
  const duration = watchTime ? elapsed : gpsEnd - gpsStart;
  let gap = Math.max(gpsStart - start, duration - (gpsEnd - start));
  let distance = 0;
  const points = fixes.map((p, i) => {
    if (
      ![p.lat, p.lon, p.t].every(Number.isFinite) ||
      Math.abs(p.lat) > 90 ||
      Math.abs(p.lon) > 180 ||
      (i && p.t <= fixes[i - 1].t)
    )
      throw Error("Check GPS coordinates and recording times.");
    if (i) {
      distance += metres(fixes[i - 1], p);
      gap = Math.max(gap, p.t - fixes[i - 1].t);
    }
    return { ...p, d: distance, t: p.t - start };
  });
  if (distance < 50)
    throw Error(
      "Choose a recorded route with at least 50 m of timed GPS points.",
    );
  return {
    name,
    start,
    distance,
    points,
    duration,
    gpsStart,
    gpsEnd,
    session,
    watchTime,
    warning:
      gap > 10
        ? "GPS gap of " +
          clock(gap) +
          ". Positions between fixes are estimates."
        : undefined,
  };
}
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
  const mix = (k: keyof Point) => a[k] + f * (b[k] - a[k]);
  return { lat: mix("lat"), lon: mix("lon"), d: mix("d"), t: mix("t") };
}
// Constrain projection by course progress to disambiguate nearby laps and returns.
function project(p: Point, expected: number, ghost: Run) {
  const window = Math.min(150, ghost.distance * 0.05);
  let score = Infinity,
    d = expected,
    error = Infinity;
  const pts = ghost.points;
  let l = 0,
    r = pts.length - 1;
  while (l + 1 < r) {
    const m = (l + r) >> 1;
    if (pts[m].d < expected - window) l = m;
    else r = m;
  }
  for (let i = l; i < pts.length - 1 && pts[i].d <= expected + window; i++) {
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
export function compare(you: Run, ghost: Run) {
  const n = Math.min(2000, Math.max(50, Math.ceil(you.distance / 10)));
  let last = 0,
    bad = 0;
  const aligned = Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n,
      p = sample(you, "d", f * you.distance);
    const match = project(p, f * ghost.distance, ghost);
    if (match.error > 35) bad++;
    last = i === 0 ? 0 : i === n ? ghost.distance : Math.max(last, match.d);
    return last;
  });
  const matches =
    bad / n < 0.08 &&
    Math.abs(you.distance / ghost.distance - 1) < 0.12 &&
    [0, 1].every(
      (f) =>
        metres(
          sample(you, "d", f * you.distance),
          sample(ghost, "d", f * ghost.distance),
        ) < 60,
    );
  function ghostDistance(d: number) {
    const x = Math.min(n, (d / you.distance) * n),
      i = Math.min(n - 1, Math.floor(x));
    return aligned[i] + (aligned[i + 1] - aligned[i]) * (x - i);
  }
  function gap(d: number) {
    return sample(ghost, "d", ghostDistance(d)).t - sample(you, "d", d).t;
  }
  function courseDistance(d: number) {
    if (d <= 0) return 0;
    if (d >= ghost.distance) return you.distance;
    let l = 0,
      r = n;
    while (l + 1 < r) {
      const mid = (l + r) >> 1;
      if (aligned[mid] < d) l = mid;
      else r = mid;
    }
    return (
      (you.distance * (l + (d - aligned[l]) / (aligned[r] - aligned[l]))) / n
    );
  }
  return { matches, ghostDistance, courseDistance, gap };
}
export function clock(t: number) {
  const s = Math.round(t);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
