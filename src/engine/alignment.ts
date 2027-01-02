import { type Coordinate, metres, projectNear } from "./geometry";
import { hasRoute, type Run } from "./recording";
import { sample } from "./sampling";

// Constrain projection by course progress to disambiguate nearby laps and returns.
const projectionWindow = (run: Run) => Math.min(150, run.distance * 0.05);

export function compatibleDistances(a: number, b: number) {
  return Math.min(a, b) / Math.max(a, b) >= 0.9;
}

export function endpointsMatch(a: Coordinate, b: Coordinate) {
  return metres(a, b) <= 35;
}

const incomplete = new WeakMap<Run, boolean>();
function missingCoverage(run: Run) {
  let missing = incomplete.get(run);
  if (missing === undefined) {
    missing =
      run.points[0].t > 30 ||
      run.duration - run.points[run.points.length - 1].t > 30 ||
      run.points.some((p, i) => i > 0 && p.d - run.points[i - 1].d > 250);
    incomplete.set(run, missing);
  }
  return missing;
}

export function coverageMismatch(you: Run, ghost: Run) {
  if (!hasRoute(you) || !hasRoute(ghost)) return "Both runs need a GPS route.";
  if (!endpointsMatch(you.points[0], ghost.points[0]))
    return "Start points are too far apart.";
  if (
    !endpointsMatch(
      you.points[you.points.length - 1],
      ghost.points[ghost.points.length - 1],
    )
  )
    return "Finish points are too far apart.";
  if (!compatibleDistances(you.distance, ghost.distance))
    return "GPS distances differ by more than 10%. Check lap counts.";
  if (missingCoverage(you) || missingCoverage(ghost))
    return "Too much of the route is missing GPS coverage.";
}

// A conservative upper bound for the projection score, in both directions.
// At equal fractional progress the containing segment is in the search window.
// Its nearest point is no farther than the interpolated position, and its
// progress penalty is at most (150 m window + 10 m segment) * 0.12 = 19.2 m.
// With at most 4 m between grid samples and slope <= 1.5, each trace can
// move at most 3 m from the nearest sample. Thus 9 + 6 + 19.2 < 35 m.
// Unscaled longitude overestimates east-west distances at every latitude.
type Grid = { samples: Float64Array; anchor?: Grid };
export function routeGrids() {
  return new WeakMap<Run, Grid | null>();
}
type Grids = ReturnType<typeof routeGrids>;
function grid(run: Run, grids: Grids) {
  if (!grids.has(run)) grids.set(run, buildGrid(run));
  return grids.get(run);
}

function buildGrid({ points, distance }: Run): Grid | null {
  if (
    distance > 100000 ||
    distance <= 0 ||
    points[0].d !== 0 ||
    points[points.length - 1].d !== distance
  )
    return null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      step = b.d - a.d;
    if (
      Math.abs(a.lat) > 90 ||
      Math.abs(a.lon) > 180 ||
      step <= 0 ||
      step > 10 ||
      Math.hypot(b.lat - a.lat, b.lon - a.lon) * 111195 > 1.5 * step
    )
      return null;
  }
  // Bucket similar lengths together so they share the same fractions.
  const n = 2 ** Math.ceil(Math.log2(Math.max(1, distance / 4)));
  const result = new Float64Array(2 * (n + 1));
  let j = 1;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * distance;
    while (points[j].d < d) j++;
    const a = points[j - 1],
      b = points[j],
      f = (d - a.d) / (b.d - a.d);
    result[2 * i] = a.lat + f * (b.lat - a.lat);
    result[2 * i + 1] = a.lon + f * (b.lon - a.lon);
  }
  return { samples: result };
}

function closeThroughout(a: Run, b: Run, grids: Grids) {
  const x = grid(a, grids),
    y = grid(b, grids);
  if (!x || !y || x.samples.length !== y.samples.length) return false;
  // If both grids are within 4.5 m of the same anchor at every sample,
  // the triangle inequality proves the 9 m bound without rescanning them.
  // Never chain anchors: indirect neighbours need their own check.
  if (x.anchor && x.anchor === y.anchor) return true;
  const left = x.samples,
    right = y.samples;
  let maximum = 0;
  for (let i = 0; i < left.length; i += 2) {
    const lat = left[i] - right[i],
      lon = left[i + 1] - right[i + 1];
    maximum = Math.max(maximum, lat * lat + lon * lon);
    if (maximum > (9 / 111195) ** 2) return false;
  }
  if (
    maximum <= (4.5 / 111195) ** 2 &&
    !x.anchor &&
    (!y.anchor || y.anchor === y)
  ) {
    y.anchor = y;
    x.anchor = y;
  }
  return true;
}

export function routeMismatch(a: Run, b: Run, grids: Grids = routeGrids()) {
  if (b.composite || b.target) return compare(a, b).reason;
  const reason = coverageMismatch(a, b);
  if (reason || closeThroughout(a, b, grids)) return reason;
  return projectionMismatch(a, b);
}

type Alignment = {
  matches: boolean;
  reason: string | undefined;
  ghostDistance: (d: number) => number;
  courseDistance: (d: number) => number;
  gap: (d: number) => number;
  analysisKnots: () => number[];
};

export function compare(you: Run, ghost: Run): Alignment {
  const mapping =
    (ghost.composite || ghost.target) && hasRoute(you) && hasRoute(ghost)
      ? alignSynthetic(you, ghost)
      : alignGps(you, ghost);
  return {
    matches: mapping.matches,
    reason: mapping.reason,
    ghostDistance: mapping.ghostDistance,
    courseDistance: mapping.courseDistance,
    gap: (d) =>
      sample(ghost, "d", mapping.ghostDistance(d)).t - sample(you, "d", d).t,
    analysisKnots: () => [
      ...you.points.map((p) => p.d),
      ...ghost.points.map((p) => mapping.courseDistance(p.d)),
      ...mapping.extraKnots(),
    ],
  };
}

function alignSynthetic(you: Run, ghost: Run) {
  const reference = ghost.composite?.reference ?? you;
  const alignment = reference === you ? undefined : compare(reference, you);
  const ghostDistance = ghost.target
    ? (d: number) => (d / you.distance) * ghost.distance
    : alignment
      ? alignment.courseDistance
      : (d: number) => d;
  const courseDistance = ghost.target
    ? (d: number) => (d / ghost.distance) * you.distance
    : alignment
      ? alignment.ghostDistance
      : (d: number) => d;
  return {
    matches: alignment?.matches ?? true,
    reason: alignment?.reason,
    ghostDistance,
    courseDistance,
    extraKnots: () => alignment?.analysisKnots().map(courseDistance) ?? [],
  };
}

function alignGps(you: Run, ghost: Run): ReturnType<typeof projectAlignment> {
  const reason = coverageMismatch(you, ghost);
  if (!reason) return projectAlignment(you, ghost);

  // A verdict alone needs no projection. Replay can still use the original
  // distance mapping for a mismatched pair.
  let projected: ReturnType<typeof projectAlignment> | undefined;
  const mapping = () => (projected ??= projectAlignment(you, ghost));
  return {
    matches: false,
    reason,
    ghostDistance: (d) => mapping().ghostDistance(d),
    courseDistance: (d) => mapping().courseDistance(d),
    extraKnots: () => mapping().extraKnots(),
  };
}

function projectionMismatch(you: Run, ghost: Run, aligned?: number[]) {
  const window = projectionWindow(ghost);
  const reverseWindow = projectionWindow(you);
  const n = Math.min(
    2000,
    Math.max(50, Math.ceil(Math.max(you.distance, ghost.distance) / 10)),
  );
  let last = 0,
    bad = 0,
    streak = 0;
  let reason: string | undefined;
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      p = sample(you, "d", f * you.distance);
    const global = f * ghost.distance;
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
    const progress = f * you.distance;
    const reverse = projectNear(
      sample(ghost, "d", global),
      progress,
      you,
      progress - reverseWindow,
      progress + reverseWindow,
    );
    if (Math.max(match.error, reverse.error) > 35) {
      bad++;
      streak++;
      if (
        bad / n >= 0.05 ||
        (streak / n) * Math.max(you.distance, ghost.distance) > 100
      ) {
        reason = "Routes diverge or follow a different direction.";
        // Only replay needs the rest of the mapping after a decisive miss.
        if (!aligned) return reason;
      }
    } else streak = 0;
    last = i === 0 ? 0 : i === n ? ghost.distance : Math.max(last, match.d);
    aligned?.push(last);
  }
  return reason;
}

function projectAlignment(you: Run, ghost: Run) {
  const aligned: number[] = [];
  const reason = projectionMismatch(you, ghost, aligned);
  const n = aligned.length - 1;
  const matches = !reason;
  function ghostDistance(d: number) {
    if (d >= you.distance) return ghost.distance;
    const x = (d / you.distance) * n,
      i = Math.min(n - 1, Math.floor(x));
    return aligned[i] + (aligned[i + 1] - aligned[i]) * (x - i);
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
  return {
    matches,
    reason,
    ghostDistance,
    courseDistance,
    extraKnots: () => aligned.map((_, i) => (you.distance * i) / n),
  };
}
