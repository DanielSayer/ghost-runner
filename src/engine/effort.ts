import { type Run } from "./recording";
import { sample } from "./sampling";

export type Crossing = NonNullable<Run["effort"]>;

// The crossing times come from observed GPS fixes. Session edges and summaries
// (including watch distance and average HR) belong only to the original run.
export function clipEffort(e: Crossing, name: string): Run {
  const { source, from, to, start, end, uncertain } = e;
  const points = [
    { ...sample(source, "d", from), t: start },
    ...source.points.filter(
      (p) => p.t > start && p.t < end && p.d >= from && p.d <= to,
    ),
    { ...sample(source, "d", to), t: end },
  ].map((p) => ({ ...p, t: p.t - start, d: p.d - from }));
  return {
    name,
    effort: e,
    points,
    start: source.start + start,
    distance: to - from,
    duration: end - start,
    warning: uncertain
      ? "Uncertain GPS coverage. Times and positions are estimates."
      : undefined,
  };
}

export function validCrossing(e: Crossing) {
  const { source, from, to, start, end, uncertain } = e;
  return (
    [from, to, start, end].every(Number.isFinite) &&
    typeof uncertain === "boolean" &&
    from >= 0 &&
    to <= source.distance + 1e-6 &&
    to - from >= 50 &&
    start >= source.points[0].t - 1e-6 &&
    end <= source.points.at(-1)!.t + 1e-6 &&
    end > start &&
    Math.abs(sample(source, "t", start).d - from) <= 0.51 &&
    Math.abs(sample(source, "t", end).d - to) <= 0.51
  );
}
