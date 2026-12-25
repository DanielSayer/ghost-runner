import { metres, projectNear } from "./geometry";
import type { Point, Run } from "./recording";
import { sample } from "./sampling";

// Constrain projection by course progress to disambiguate nearby laps and returns.
function project(p: Point, expected: number, ghost: Run) {
  const window = Math.min(150, ghost.distance * 0.05);
  return projectNear(p, expected, ghost, expected - window, expected + window);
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

export type Alignment = {
  matches: boolean;
  reason: string | undefined;
  ghostDistance: (d: number) => number;
  courseDistance: (d: number) => number;
  gap: (d: number) => number;
  analysisKnots: () => number[];
};

export function compare(you: Run, ghost: Run): Alignment {
  return (ghost.composite || ghost.target) && !you.composite
    ? alignSynthetic(you, ghost)
    : alignGps(you, ghost);
}

function alignSynthetic(you: Run, ghost: Run): Alignment {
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
    gap: (d) => sample(ghost, "d", ghostDistance(d)).t - sample(you, "d", d).t,
    analysisKnots: () => [
      ...you.points.map((p) => p.d),
      ...ghost.points.map((p) => courseDistance(p.d)),
      ...(alignment?.analysisKnots().map(courseDistance) ?? []),
    ],
  };
}

function alignGps(you: Run, ghost: Run): Alignment {
  const reason = coverageMismatch(you, ghost);
  if (!reason) return projectAlignment(you, ghost);

  // A verdict alone needs no projection. Replay can still use the original
  // distance mapping for a mismatched pair.
  let projected: Alignment | undefined;
  const mapping = () => (projected ??= projectAlignment(you, ghost, reason));
  return {
    matches: false,
    reason,
    ghostDistance: (d) => mapping().ghostDistance(d),
    courseDistance: (d) => mapping().courseDistance(d),
    gap: (d) => mapping().gap(d),
    analysisKnots: () => mapping().analysisKnots(),
  };
}

function projectAlignment(
  you: Run,
  ghost: Run,
  coverageReason?: string,
): Alignment {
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
    if (coverageReason) return coverageReason;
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
