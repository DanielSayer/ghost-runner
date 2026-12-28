import { maxProgress } from "./geometry";
import type { Run } from "./recording";

// Elapsed time is linear between changes of either edge's enclosing fixes.
// Sweep both sets of breakpoints in order, interpolating the opposite edge.
export function* bestEffort(run: Run, distance: number) {
  if (distance <= 0 || run.distance < distance) return;
  const points = run.points;
  let best = Infinity;
  let first = 0,
    start = 0,
    steps = 0;
  for (let end = 1; end < points.length; end++) {
    if (++steps % 512 === 0) yield;
    const a = points[end - 1],
      b = points[end];
    const dt = b.t - a.t,
      metres = b.d - a.d;
    if (dt > 10 || metres > maxProgress(dt)) {
      first = start = end;
      continue;
    }

    // Starts on fixes, finishing in (a, b]. At a stationary start the
    // last fix before departure wins. Pauses inside the window still count.
    while (b.d - points[start].d >= distance) {
      if (++steps % 512 === 0) yield;
      const from = points[start++];
      const excess = b.d - from.d - distance;
      best = Math.min(best, b.t - from.t - dt * (excess / metres));
    }

    // Finish on b. The start is now bracketed by two distinct distances.
    if (start > first) {
      const left = points[start - 1],
        right = points[start];
      const fraction = (b.d - left.d - distance) / (right.d - left.d);
      best = Math.min(best, b.t - left.t - (right.t - left.t) * fraction);
    }
  }
  return Number.isFinite(best) ? best : undefined;
}
