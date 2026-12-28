import { maxProgress } from "./geometry";
import type { Run } from "./recording";

// Stats and the medal cabinet can run together after an import. Share the
// scan while it is in progress, then retain only the unrounded result.
type Time = number | undefined;
const efforts = new WeakMap<
  Run["points"],
  Map<number, Time | Generator<void, Time>>
>();

export function* bestEffort(run: Run, distance: number): Generator<void, Time> {
  if (distance <= 0 || run.distance < distance) return;
  let times = efforts.get(run.points);
  if (!times) {
    times = new Map();
    efforts.set(run.points, times);
  }
  if (!times.has(distance)) times.set(distance, scan(run.points, distance));
  for (;;) {
    const pending = times.get(distance);
    if (typeof pending !== "object") return pending;
    const step = pending.next();
    if (step.done) {
      times.set(distance, step.value);
      return step.value;
    }
    yield;
  }
}

// Elapsed time is linear between changes of either edge's enclosing fixes.
// Sweep both sets of breakpoints in order, interpolating the opposite edge.
function* scan(points: Run["points"], distance: number) {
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
  if (!Number.isFinite(best)) return;
  // Taking the minimum favours tiny negative interpolation errors. Snap
  // within a nanosecond of strict medal limits and half-second PB ties.
  const boundary = Math.round(best * 2) / 2;
  return Math.abs(best - boundary) < 1e-9 ? boundary : best;
}
