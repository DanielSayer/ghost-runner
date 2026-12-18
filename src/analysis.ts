import { Run, clock, sample } from "./race";

export function duration(seconds: number) {
  const value = Math.abs(Math.round(seconds));
  return value < 60 ? value + "s" : clock(value);
}
export function signed(seconds: number) {
  const v = Math.round(seconds);
  return (v === 0 ? "" : v > 0 ? "+" : "−") + duration(v);
}
export function analyse(run: Run, gap: (d: number) => number) {
  const splits = Array.from(
    { length: Math.ceil(run.distance / 1000) },
    (_, index) => {
      const from = index * 1000,
        to = Math.min(from + 1000, run.distance);
      const start = sample(run, "d", from).t,
        end = sample(run, "d", to).t;
      const gain = gap(to) - gap(from);
      return {
        index,
        from,
        to,
        start,
        end,
        gain,
        elapsed: end - start,
        ghost: end - start + gain,
      };
    },
  );
  const values = Array.from({ length: 201 }, (_, i) =>
    gap((run.distance * i) / 200),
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
export function sectionPoints(run: Run, split: Split) {
  return [
    sample(run, "d", split.from),
    ...run.points.filter((p) => p.d > split.from && p.d < split.to),
    sample(run, "d", split.to),
  ];
}
