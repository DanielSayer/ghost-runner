import { type Split, splitRanges, timedSplit } from "./analysis";
import { type Run } from "./recording";

export const splitLengths = [100, 250, 500, 1000] as const;
export function playbackWindow(s: Split) {
  return {
    start: Math.min(s.start, s.start + s.before),
    end: Math.max(s.end, s.end + s.after),
  };
}
export function stretch(
  run: Run,
  gap: (d: number) => number,
  a: number,
  b: number,
): Split {
  const from = Math.max(0, Math.min(run.distance, Math.min(a, b)));
  const to = Math.max(from, Math.min(run.distance, Math.max(a, b)));
  return timedSplit(run, gap, from, to, -1);
}

// For continuous piecewise-linear gaps, extrema occur when either endpoint
// crosses a knot. At a stop, sampling gives first arrival at the knot but
// departure just beyond it, so this search can miss a one-sided loss.
export function granular(
  run: Run,
  gap: (d: number) => number,
  length = 1000,
  knots = run.points.map((p) => p.d),
  planned = false,
) {
  if (!(length > 0) || !Number.isFinite(length))
    throw Error("Invalid split length");
  const usePlan = planned && length === 1000;
  const splits: Split[] = usePlan
    ? splitRanges(run.distance).map(({ from, to, index }) =>
        timedSplit(run, gap, from, to, index),
      )
    : [];
  if (!usePlan)
    for (let from = 0; from < run.distance - 1e-6; from += length)
      splits.push({
        ...stretch(run, gap, from, from + length),
        index: splits.length,
      });
  const window = Math.min(length, run.distance),
    last = run.distance - window;
  const starts = [
    ...new Set(
      [0, last, ...knots.flatMap((d) => [d, d - window])].filter(
        (d) => d >= 0 && d <= last,
      ),
    ),
  ].sort((a, b) => a - b);
  let worst: Split | undefined;
  for (const from of starts) {
    const candidate = stretch(run, gap, from, from + window);
    if (
      candidate.gain < -0.05 &&
      (!worst || candidate.gain < worst.gain - 1e-8)
    )
      worst = candidate;
  }
  return {
    splits,
    values: Array.from({ length: 201 }, (_, i) =>
      gap((run.distance * i) / 200),
    ),
    worst,
  };
}
export function changeLabel(gain: number) {
  return Math.abs(gain) < 0.05
    ? "Level"
    : `${Math.abs(gain).toFixed(1)}s ${gain > 0 ? "gained" : "lost"}`;
}
export function preciseTime(t: number) {
  const tenths = Math.round(Math.abs(t) * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
}
export function leadLabel(t: number) {
  return Math.abs(t) < 0.05
    ? "level"
    : `${Math.abs(t).toFixed(1)}s ${t > 0 ? "ahead" : "behind"}`;
}

export function stretchClocks(s: Split) {
  return `You ${preciseTime(s.elapsed)}, ghost ${preciseTime(s.ghost)}`;
}

export function leadRange(s: Split) {
  return `${leadLabel(s.before)} to ${leadLabel(s.after)}`;
}
