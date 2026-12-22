// hr: heart rate in bpm, present only when the recording measured it.
export type Fix = { lat: number; lon: number; t: number; hr?: number };
export type Point = Fix & { d: number };
export type Session = {
  start?: number;
  elapsed?: number;
  timer?: number;
  distance?: number;
  avgHr?: number;
  maxHr?: number;
  hrZones?: { seconds: number[]; boundaries?: number[] };
};
export function validZoneTimes(values: unknown): values is number[] {
  return (
    Array.isArray(values) &&
    values.length >= 2 &&
    values.length <= 16 &&
    values.every((v) => Number.isFinite(v) && v >= 0) &&
    values.some((v) => v > 0)
  );
}
export function validBoundaries(
  values: unknown,
  count: number,
): values is number[] {
  return (
    Array.isArray(values) &&
    values.length === count - 1 &&
    values.every(
      (v, i) =>
        Number.isInteger(v) && v > 0 && v < 255 && (!i || v > values[i - 1]),
    )
  );
}
// Drop sensor dropouts and invalid markers instead of rejecting the run.
export function heartRate(value: unknown) {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 20 && n <= 250
    ? n
    : undefined;
}
function withHr<T extends object>(value: T, hr: unknown): T & { hr?: number } {
  const bpm = heartRate(hr);
  return bpm == null ? value : { ...value, hr: bpm };
}
function cleanSession(session?: Session): Session | undefined {
  if (!session) return;
  const { avgHr, maxHr, ...rest } = session;
  const avg = heartRate(avgHr),
    max = heartRate(maxHr);
  return {
    ...rest,
    ...(avg == null ? {} : { avgHr: avg }),
    ...(max == null ? {} : { maxHr: max }),
  };
}
export type Run = {
  // Derived replay only. Never stored as an activity.
  composite?: {
    reference: Run;
    sources: Run[];
    sections: {
      from: number;
      to: number;
      seconds: number;
      run: Run;
      ties: Run[];
    }[];
  };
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
export function track(name: string, fixes: Fix[], raw?: Session): Run {
  const session = cleanSession(raw);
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
    return withHr(
      { lat: p.lat, lon: p.lon, t: p.t - start, d: distance },
      p.hr,
    );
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
  const mix = (k: "lat" | "lon" | "d" | "t") => a[k] + f * (b[k] - a[k]);
  const point = { lat: mix("lat"), lon: mix("lon"), d: mix("d"), t: mix("t") };
  return a.hr != null && b.hr != null
    ? { ...point, hr: a.hr + f * (b.hr - a.hr) }
    : point;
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

export function compare(
  you: Run,
  ghost: Run,
): {
  matches: boolean;
  reason: string | undefined;
  ghostDistance: (d: number) => number;
  courseDistance: (d: number) => number;
  gap: (d: number) => number;
  analysisKnots: () => number[];
} {
  if (ghost.composite && !you.composite) {
    const reference = ghost.composite.reference;
    const alignment = reference === you ? undefined : compare(reference, you);
    const ghostDistance = alignment
      ? alignment.courseDistance
      : (d: number) => d;
    const courseDistance = alignment
      ? alignment.ghostDistance
      : (d: number) => d;
    return {
      matches: alignment?.matches ?? true,
      reason: alignment?.reason,
      ghostDistance,
      courseDistance,
      gap: (d) =>
        sample(ghost, "d", ghostDistance(d)).t - sample(you, "d", d).t,
      analysisKnots: () => [
        ...you.points.map((p) => p.d),
        ...ghost.points.map((p) => courseDistance(p.d)),
        ...(alignment?.analysisKnots().map(courseDistance) ?? []),
      ],
    };
  }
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
    const global = f * ghost.distance;
    const window = Math.min(150, ghost.distance * 0.05);
    // Follow accepted progress through turns instead of snapping to a nearby
    // outbound leg when GPS distance drift is uneven across the recording.
    const expected = Math.max(
      global - window,
      Math.min(global + window, i ? last + ghost.distance / n : 0),
    );
    const match = projectNear(
      p,
      expected,
      ghost,
      global - window,
      global + window,
    );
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
function sameRecording(old: Run, run: Run) {
  return (
    (old.gpsStart ?? old.start) === run.gpsStart &&
    old.points.length === run.points.length &&
    old.points.every((p, i) => {
      const q = run.points[i];
      return (
        p.lat === q.lat &&
        p.lon === q.lon &&
        old.start + p.t === run.start + q.t
      );
    })
  );
}
// Combine two decodes of one recording. Timing comes from the better source;
// heart rate fills in from either so re-imports only ever add data.
function enrich(old: Run, run: Run): Run | undefined {
  const upgrade = old.gpsStart == null || (!old.session && !!run.session);
  const base = upgrade ? run : old,
    other = upgrade ? old : run;
  let gained = upgrade;
  const points = base.points.map((p, i) => {
    const hr = other.points[i].hr;
    if (p.hr != null || hr == null) return p;
    gained = true;
    return { ...p, hr };
  });
  let session = base.session;
  if (other.session) {
    const fill: Session = {};
    const zones = other.session.hrZones;
    if (
      zones &&
      (!session?.hrZones || (!session.hrZones.boundaries && zones.boundaries))
    )
      fill.hrZones = zones;
    for (const k of ["avgHr", "maxHr"] as const)
      if (session?.[k] == null && other.session[k] != null)
        fill[k] = other.session[k];
    if (Object.keys(fill).length) {
      gained = true;
      session = { ...(session ?? {}), ...fill };
    }
  }
  if (!gained) return;
  return {
    ...old,
    ...base,
    name: old.name,
    points,
    ...(session ? { session } : {}),
  };
}
export function mergeRuns(saved: Run[], added: Run[]) {
  const runs = [...saved];
  for (const run of added) {
    const index = runs.findIndex((old) => sameRecording(old, run));
    if (index < 0) runs.unshift(run);
    else {
      const merged = enrich(runs[index], run);
      if (merged) runs[index] = merged;
    }
  }
  return runs;
}
