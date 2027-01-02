import {
  type Coordinate,
  longitudeScale,
  metres,
  progressCost,
  projectNear,
} from "./geometry";
import { hasRoute, type Run } from "./recording";
import { sample } from "./sampling";

// Verdicts are remembered between launches. After changing any rule or number
// here, in projectNear or in sample, bump the key in library/matches.ts.

// Constrain projection by course progress to disambiguate nearby laps and returns.
const projectionWindow = (run: { distance: number }) =>
  Math.min(150, run.distance * 0.05);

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

// Flat copies of a trace, in metres of latitude and unscaled longitude. Hermes
// runs the proof below several times faster on these than on point objects.
function buildTrace({ points, distance }: Run) {
  const size = points.length;
  const d = new Float64Array(size),
    x = new Float64Array(size),
    y = new Float64Array(size),
    scale = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const p = points[i];
    d[i] = p.d;
    x[i] = p.lon * 111195;
    y[i] = p.lat * 111195;
    scale[i] = longitudeScale(p.lat);
  }
  return { d, x, y, scale, distance };
}
type Trace = ReturnType<typeof buildTrace>;
// Share one of these across a batch and drop it afterwards.
export const routeTraces = () => new WeakMap<Run, Trace>();
function trace(run: Run, traces: ReturnType<typeof routeTraces>) {
  let result = traces.get(run);
  if (!result) traces.set(run, (result = buildTrace(run)));
  return result;
}

// Flag the samples where the projection of `from` onto `to` isn't certain to be
// within tolerance, or return nothing when all are. The projection has the
// lowest cost and can't be farther away than that cost, so one cheap enough
// segment is proof. `uncertainty` is how far the expected progress can be from
// the equal fraction. The last segment predicts the next, so most samples need
// a single look. Written without calls because every new pair runs this loop.
function unproven(from: Trace, to: Trace, n: number, uncertainty: number) {
  const window = projectionWindow(to);
  // The margin covers rounding.
  const limit = tolerance - uncertainty * progressCost - 0.01;
  const reach = Math.min(window, limit / progressCost);
  const { d: ad, x: ax, y: ay } = from;
  const { d: bd, x: bx, y: by, scale } = to;
  const lastFrom = ad.length - 2,
    lastTo = bd.length - 2;
  let flags: Uint8Array | undefined;
  let count = 0,
    j = 0,
    k = 0,
    lag = 0;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * from.distance,
      level = (i / n) * to.distance;
    while (j < lastFrom && ad[j + 1] < d) j++;
    const f =
      d <= ad[j] ? 0 : d >= ad[j + 1] ? 1 : (d - ad[j]) / (ad[j + 1] - ad[j]);
    const px = ax[j] + f * (ax[j + 1] - ax[j]),
      py = ay[j] + f * (ay[j + 1] - ay[j]);
    while (k < lastTo && bd[k + 1] < level + lag) k++;
    while (k > 0 && bd[k] > level + lag) k--;
    let index = k,
      back = k,
      on = k;
    for (;;) {
      // The same projection as projectNear.
      const vx = (bx[index + 1] - bx[index]) * scale[index],
        vy = by[index + 1] - by[index],
        wx = (px - bx[index]) * scale[index],
        wy = py - by[index];
      let along = (vx * wx + vy * wy) / (vx * vx + vy * vy || 1);
      along = along < 0 ? 0 : along > 1 ? 1 : along;
      const drift = bd[index] + along * (bd[index + 1] - bd[index]) - level;
      const size = drift < 0 ? -drift : drift;
      const room = limit - size * progressCost;
      const ex = wx - vx * along,
        ey = wy - vy * along;
      if (size <= window && room >= 0 && ex * ex + ey * ey <= room * room) {
        k = index;
        lag = drift;
        break;
      }
      const canGoOn = on < lastTo && bd[on + 1] <= level + reach,
        canGoBack = back > 0 && bd[back] >= level - reach;
      if (canGoOn && (!canGoBack || on - k <= k - back)) index = ++on;
      else if (canGoBack) index = --back;
      else {
        flags ??= new Uint8Array(n + 1);
        flags[i] = 1;
        // Scanning for proof is slow off the route, and no longer useful.
        if (++count >= n * 0.05) return flags.fill(1, i);
        break;
      }
    }
  }
  return flags;
}

// The same verdict as compare() without its distance mapping.
export function routeMismatch(a: Run, b: Run, traces = routeTraces()) {
  if (b.composite || b.target) return compare(a, b).reason;
  const reason = coverageMismatch(a, b);
  if (reason) return reason;
  const n = sampleCount(a, b),
    you = trace(a, traces),
    ghost = trace(b, traces);
  // Forward projection follows earlier progress anywhere in its window. Reverse
  // projection always expects the equal fraction.
  const forward = unproven(you, ghost, n, projectionWindow(b)),
    reverse = unproven(ghost, you, n, 0);
  if (!forward && !reverse) return;
  // Counting every uncertain sample as a miss can only overstate the mismatch.
  const tooMany = missCounter(a, b, n);
  for (let i = 0; i <= n; i++)
    if (tooMany(!!forward?.[i] || !!reverse?.[i]))
      return projectionMismatch(a, b, reverse);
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

function projectionMismatch(
  you: Run,
  ghost: Run,
  reverse: Uint8Array | undefined,
  aligned?: number[],
) {
  const window = projectionWindow(ghost);
  const reverseWindow = projectionWindow(you);
  const n = sampleCount(you, ghost);
  function reverseClose(i: number) {
    if (!reverse?.[i]) return true;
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
  const reverse = unproven(
    buildTrace(ghost),
    buildTrace(you),
    sampleCount(you, ghost),
    0,
  );
  const reason = projectionMismatch(you, ghost, reverse, aligned);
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
