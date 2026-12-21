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
  return projectNear(p, expected, ghost, expected - window, expected + window);
}

export function projectNear(
  p: Fix,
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
export function coverageMismatch(you: Run, ghost: Run) {
  if (metres(you.points[0], ghost.points[0]) > 35)
    return "Start points are too far apart.";
  if (
    metres(
      you.points[you.points.length - 1],
      ghost.points[ghost.points.length - 1],
    ) > 35
  )
    return "Finish points are too far apart.";
  if (
    Math.min(you.distance, ghost.distance) /
      Math.max(you.distance, ghost.distance) <
    0.9
  )
    return "GPS distances differ by more than 10%. Check lap counts.";
  for (const run of [you, ghost]) {
    if (
      run.points[0].t > 30 ||
      run.duration - run.points[run.points.length - 1].t > 30 ||
      run.points.some((p, i) => i && p.d - run.points[i - 1].d > 250)
    )
      return "Too much of the route is missing GPS coverage.";
  }
}

export function compare(you: Run, ghost: Run) {
  const n = Math.min(
    2000,
    Math.max(50, Math.ceil(Math.max(you.distance, ghost.distance) / 10)),
  );
  let last = 0,
    bad = 0,
    streak = 0,
    longest = 0;
  const aligned = Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n,
      p = sample(you, "d", f * you.distance);
    const match = project(p, f * ghost.distance, ghost);
    const reverse = project(
      sample(ghost, "d", f * ghost.distance),
      f * you.distance,
      you,
    );
    if (Math.max(match.error, reverse.error) > 35) {
      bad++;
      longest = Math.max(longest, ++streak);
    } else streak = 0;
    last = i === 0 ? 0 : i === n ? ghost.distance : Math.max(last, match.d);
    return last;
  });
  function mismatch() {
    const reason = coverageMismatch(you, ghost);
    if (reason) return reason;
    if (
      bad / n >= 0.05 ||
      (longest / n) * Math.max(you.distance, ghost.distance) > 100
    )
      return "Routes diverge or follow a different direction.";
  }
  const reason = mismatch();
  const matches = !reason;
  function ghostDistance(d: number) {
    if (d >= you.distance) return ghost.distance;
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
  const analysisKnots = () => [
    ...you.points.map((p) => p.d),
    ...ghost.points.map((p) => courseDistance(p.d)),
    ...aligned.map((_, i) => (you.distance * i) / n),
  ];
  return { matches, reason, ghostDistance, courseDistance, gap, analysisKnots };
}
export function clock(t: number) {
  const s = Math.round(t);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

// Older saves have only fix-relative timestamps. Identify the original recording
// by every timed coordinate, never just the filename or rounded totals.
export function mergeRuns(saved: Run[], added: Run[]) {
  const runs = [...saved];
  for (const run of added) {
    const index = runs.findIndex(
      (old) =>
        (old.gpsStart ?? old.start) === run.gpsStart &&
        old.points.length === run.points.length &&
        old.points.every((p, i) => {
          const q = run.points[i];
          return (
            p.lat === q.lat &&
            p.lon === q.lon &&
            old.start + p.t === run.start + q.t
          );
        }),
    );
    if (index < 0) runs.unshift(run);
    else if (
      runs[index].gpsStart == null ||
      (!runs[index].session && run.session)
    ) {
      runs[index] = { ...runs[index], ...run, name: runs[index].name };
    }
  }
  return runs;
}
