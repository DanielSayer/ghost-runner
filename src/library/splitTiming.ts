import { compare } from "../engine/alignment";
import { splitRanges } from "../engine/analysis";
import { metres } from "../engine/geometry";
import type { Run } from "../engine/recording";
import { sample } from "../engine/sampling";

const splitCache = new WeakMap<
  Run,
  WeakMap<Run, ReturnType<typeof alignedTiming>>
>();
export function plannedSections(reference: Run, run: Run, distance: number) {
  return alignedTiming(reference, run, distance).splits;
}
function alignedTiming(reference: Run, run: Run, plannedDistance?: number) {
  const alignment =
    plannedDistance || reference === run ? undefined : compare(reference, run);
  if (alignment && !alignment.matches)
    return { splits: [], halfway: undefined };
  const distance = plannedDistance ?? reference.distance;
  const position = (d: number) =>
    plannedDistance
      ? (d / plannedDistance) * run.distance
      : (alignment?.ghostDistance(d) ?? d);
  const halfway =
    plannedDistance === undefined
      ? sample(run, "d", position(distance / 2)).t
      : undefined;
  const splits = splitRanges(distance).map((s) => {
    const from = position(s.from);
    const to = position(s.to);
    const start = sample(run, "d", from).t,
      end = sample(run, "d", to).t;
    // A missing observation cannot establish a best recorded section.
    // Planned splits compare progress within an already matched course.
    // Keep strict endpoint checks for geographic bests only.
    const gap =
      (!plannedDistance &&
        s.from === 0 &&
        metres(reference.points[0], run.points[0]) > 10) ||
      (!plannedDistance &&
        s.to === distance &&
        metres(reference.points.at(-1)!, run.points.at(-1)!) > 10) ||
      to - from < (s.to - s.from) * 0.9 ||
      run.points.some(
        (p, i) =>
          i > 0 &&
          p.t - run.points[i - 1].t > 10 &&
          p.t > start &&
          run.points[i - 1].t < end,
      ) ||
      (start === 0 && run.points[0].t > 10) ||
      (end === run.duration &&
        run.duration - run.points[run.points.length - 1].t > 10);
    return {
      from: s.from,
      to: s.to,
      start,
      end,
      elapsed: end - start,
      seconds: Math.round(end) - Math.round(start),
      run,
      gap,
    };
  });
  return { splits, halfway };
}
export function eligibleSection(
  section: { gap: boolean; elapsed: number } | undefined,
) {
  return !!section && !section.gap && section.elapsed > 0;
}

export function recordedSplits(reference: Run, run: Run) {
  return recordedTiming(reference, run).splits;
}
export function recordedTiming(reference: Run, run: Run) {
  let row = splitCache.get(reference);
  if (!row) splitCache.set(reference, (row = new WeakMap()));
  let result = row.get(run);
  if (!result) row.set(run, (result = alignedTiming(reference, run)));
  return result;
}
