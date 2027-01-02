import {
  type Coordinate,
  metres,
  progressCost,
  projectNear,
  projectSegment,
} from "./geometry";
import { hasRoute, type Run } from "./recording";
import { sample } from "./sampling";

// Verdicts are remembered between launches. After changing any rule or number
// here, in projectNear or in sample, bump the key in library/matches.ts.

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

// A sideways error above this counts against the match.
const tolerance = 35;
const sampleCount = (a: Run, b: Run) =>
  Math.min(
    2000,
    Math.max(50, Math.ceil(Math.max(a.distance, b.distance) / 10)),
  );

// Count samples outside tolerance, and report once there are too many.
function missCounter(you: Run, ghost: Run, n: number) {
  const length = Math.max(you.distance, ghost.distance);
  let bad = 0,
    streak = 0;
  return (miss: boolean) => {
    if (!miss) streak = 0;
    else {
      bad++;
      streak++;
    }
    return miss && (bad / n >= 0.05 || (streak / n) * length > 100);
  };
}

// Check whether the projection of `run` onto `onto` is certain to be within
// tolerance at a sample, without finding it. The projection has the lowest cost
// and can't be farther away than that cost, so one cheap enough segment is
// proof. `uncertainty` is how far the expected progress can be from the equal
// fraction. Ask for samples in order: the last segment predicts the next, so
// most need a single look.
function closeTo(run: Run, onto: Run, n: number, uncertainty: number) {
  const window = projectionWindow(onto);
  // The margin covers rounding.
  const limit = tolerance - uncertainty * progressCost - 0.01;
  const reach = Math.min(window, limit / progressCost);
  const from = run.points,
    to = onto.points;
  const p = { lat: 0, lon: 0 };
  let j = 0,
    k = 0,
    lag = 0,
    level = 0;
  function passes(index: number) {
    const hit = projectSegment(p, to, index);
    const drift = hit.d - level;
    if (
      Math.abs(drift) > window ||
      hit.error + Math.abs(drift) * progressCost > limit
    )
      return false;
    k = index;
    lag = drift;
    return true;
  }
  return (i: number) => {
    const d = (i / n) * run.distance;
    level = (i / n) * onto.distance;
    while (j < from.length - 2 && from[j + 1].d < d) j++;
    const a = from[j],
      b = from[j + 1];
    const f = d <= a.d ? 0 : d >= b.d ? 1 : (d - a.d) / (b.d - a.d);
    p.lat = a.lat + f * (b.lat - a.lat);
    p.lon = a.lon + f * (b.lon - a.lon);
    while (k < to.length - 2 && to[k + 1].d < level + lag) k++;
    while (k > 0 && to[k].d > level + lag) k--;
    if (passes(k)) return true;
    let l = k,
      r = k;
    for (;;) {
      const back = l > 0 && to[l].d >= level - reach,
        on = r < to.length - 2 && to[r + 1].d <= level + reach;
      if (!back && !on) return false;
      if ((on && passes(++r)) || (back && passes(--l))) return true;
    }
  };
}

// Counting every uncertain sample as a miss can only overstate the mismatch.
function certainMatch(a: Run, b: Run) {
  const n = sampleCount(a, b);
  const tooMany = missCounter(a, b, n);
  // Forward projection follows earlier progress anywhere in its window. Reverse
  // projection always expects the equal fraction.
  const forward = closeTo(a, b, n, projectionWindow(b)),
    reverse = closeTo(b, a, n, 0);
  for (let i = 0; i <= n; i++) {
    const close = forward(i);
    if (tooMany(!reverse(i) || !close)) return false;
  }
  return true;
}

// The same verdict as compare() without its distance mapping.
export function routeMismatch(a: Run, b: Run) {
  if (b.composite || b.target) return compare(a, b).reason;
  const reason = coverageMismatch(a, b);
  if (reason || certainMatch(a, b)) return reason;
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
  const n = sampleCount(you, ghost);
  const certain = closeTo(ghost, you, n, 0);
  function reverseClose(i: number) {
    if (certain(i)) return true;
    const progress = (i / n) * you.distance;
    const { error } = projectNear(
      sample(ghost, "d", (i / n) * ghost.distance),
      progress,
      you,
      progress - reverseWindow,
      progress + reverseWindow,
    );
    return error <= tolerance;
  }
  const tooMany = missCounter(you, ghost, n);
  let last = 0;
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
    if (tooMany(match.error > tolerance || !reverseClose(i))) {
      reason = "Routes diverge or follow a different direction.";
      // Only replay needs the rest of the mapping after a decisive miss.
      if (!aligned) return reason;
    }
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
