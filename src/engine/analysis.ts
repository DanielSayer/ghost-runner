import { type Run } from "./recording";
import { clock } from "./clock";
import { sample } from "./sampling";

export function duration(seconds: number) {
  const value = Math.abs(Math.round(seconds));
  return value < 60 ? value + "s" : clock(value);
}
export function signed(seconds: number) {
  const v = Math.round(seconds);
  return (v === 0 ? "" : v > 0 ? "+" : "−") + duration(v);
}
export function splitRanges(distance: number) {
  const count = Math.max(
    1,
    Math.floor(distance / 1000) + Number(distance % 1000 >= 50),
  );
  return Array.from({ length: count }, (_, index) => {
    const from = index * 1000,
      to = index === count - 1 ? distance : from + 1000;
    return { index, from, to };
  });
}
export function analyse(run: Run, gap: (d: number) => number) {
  const splits = splitRanges(run.distance).map(({ index, from, to }) => {
    const start = sample(run, "d", from).t,
      end = sample(run, "d", to).t;
    const before = gap(from),
      after = gap(to);
    const gain = after - before;
    return {
      index,
      from,
      to,
      start,
      end,
      gain,
      before,
      after,
      elapsed: end - start,
      ghost: end - start + gain,
    };
  });
  const values = Array.from({ length: 201 }, (_, i) =>
    gap(run.distance * (i / 200)),
  );
  const best = splits.reduce((a, b) => (a.gain >= b.gain ? a : b));
  const worst = splits.reduce((a, b) => (a.gain <= b.gain ? a : b));
  return {
    splits,
    values,
    best: Math.round(best.gain) > 0 ? best : undefined,
    worst: Math.round(worst.gain) < 0 ? worst : undefined,
  };
}
export type Analysis = ReturnType<typeof analyse>;
export type Split = Analysis["splits"][number];
export function sectionPoints(run: Run, split: Pick<Split, "from" | "to">) {
  // Skip all fixes at the start, including stationary samples.
  const { points } = run;
  let lo = 0,
    hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid].d <= split.from) lo = mid + 1;
    else hi = mid;
  }
  const section = [sample(run, "d", split.from)];
  for (; lo < points.length && points[lo].d < split.to; lo++)
    section.push(points[lo]);
  section.push(sample(run, "d", split.to));
  return section;
}

export function gainSections(run: Run, splits: Split[]) {
  const merged: { points: typeof run.points; gain: number }[] = [];
  for (const s of splits) {
    const sign = Math.abs(s.gain) < 0.05 ? 0 : Math.sign(s.gain);
    const last = merged[merged.length - 1];
    const points = sectionPoints(run, s);
    if (last && last.gain === sign) last.points.push(...points.slice(1));
    else merged.push({ points, gain: sign });
  }
  return merged;
}
