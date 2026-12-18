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

export function turningPoint(data: Analysis) {
  const { best, worst } = data;
  const split =
    best && worst ? (best.gain >= -worst.gain ? best : worst) : (best ?? worst);
  if (!split) return "All splits were level to the nearest second.";
  const describe = (seconds: number) =>
    Math.round(seconds) === 0
      ? "level"
      : duration(seconds) + (seconds > 0 ? " ahead" : " behind");
  const where =
    split.to - split.from < 999.99
      ? "the final " + Math.round(split.to - split.from) + " m"
      : "kilometre " + (split.index + 1);
  return (
    "You " +
    (split.gain > 0 ? "gained " : "lost ") +
    duration(split.gain) +
    " in " +
    where +
    ", going from " +
    describe(split.before) +
    " to " +
    describe(split.after) +
    "."
  );
}
