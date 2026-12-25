import { Split, splitRanges } from "./analysis";
import { type Run } from "./recording";
import { sample } from "./sampling";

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
  const start = sample(run, "d", from).t,
    end = sample(run, "d", to).t;
  const before = gap(from),
    after = gap(to),
    gain = after - before;
  return {
    index: -1,
    from,
    to,
    start,
    end,
    before,
    after,
    gain,
    elapsed: end - start,
    ghost: end - start + gain,
  };
}

// Gap is piecewise linear. A fixed-length window reaches its extrema when
// either endpoint crosses a timing/alignment knot, including shifted knots.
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
    ? splitRanges(run.distance).map(({ from, to, index }) => ({
        ...stretch(run, gap, from, to),
        index,
      }))
    : [];
  if (!usePlan)
    for (let from = 0; from < run.distance - 1e-6; from += length)
      splits.push({
        ...stretch(run, gap, from, Math.min(run.distance, from + length)),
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
  const best = splits.reduce<Split | undefined>(
    (a, b) => (!a || b.gain > a.gain ? b : a),
    undefined,
  );
  return {
    splits,
    values: Array.from({ length: 201 }, (_, i) =>
      gap((run.distance * i) / 200),
    ),
    best: best && best.gain >= 0.05 ? best : undefined,
    worst,
  };
}
export function rangeLabel(s: Pick<Split, "from" | "to">) {
  return `${(s.from / 1000).toFixed(3)}–${(s.to / 1000).toFixed(3)} km`;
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
