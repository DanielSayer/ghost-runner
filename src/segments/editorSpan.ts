import { clock } from "../engine/clock";
import { sample } from "../engine/sampling";
import { hasRoute, type Point, type Run } from "../engine/recording";
import type { Span } from "../engine/segmentMatch";

type Draft = { from: string; to: string };
export const minimumSpan = 100;

export const usable = (run: Run) =>
  hasRoute(run) &&
  !run.composite &&
  !run.target &&
  !run.effort &&
  run.distance >= minimumSpan;

export const lastStart = (distance: number) =>
  Math.floor(distance - minimumSpan);

/** Whole metres, except that the run's end keeps its exact GPS distance. */
function snap(distance: number, metres: number) {
  const whole = Math.max(0, Math.round(metres));
  return whole >= Math.round(distance) ? distance : whole;
}

export const initialSpan = (distance: number): Span => ({
  from: 0,
  to: snap(distance, 1000),
});

/** Move one boundary, pushing the other only to keep the minimum length. */
export function moveBoundary(
  distance: number,
  base: Span,
  key: keyof Span,
  metres: number,
): Span {
  if (key === "from") {
    const from = Math.min(snap(distance, metres), lastStart(distance));
    return { from, to: Math.max(base.to, from + minimumSpan) };
  }
  const to = Math.max(minimumSpan, snap(distance, metres));
  return { from: Math.min(base.from, Math.floor(to - minimumSpan)), to };
}

export const toDraft = ({ from, to }: Span): Draft => ({
  from: String(Math.round(from)),
  to: String(Math.round(to)),
});

/** The rounded finish restores the exact GPS endpoint. Reject other invalid values. */
export function readDraft(
  distance: number,
  draft: Draft,
): { span: Span; error?: undefined } | { span?: undefined; error: string } {
  if (![draft.from, draft.to].every((v) => /^\d+$/.test(v)))
    return { error: "Enter start and end in whole metres." };
  const from = Number(draft.from),
    end = Number(draft.to),
    limit = Math.round(distance);
  if (from > limit || end > limit)
    return { error: `This run ends at ${limit} m.` };
  if (from >= end) return { error: "Start must be before end." };
  const to = snap(distance, end);
  if (to - from < minimumSpan)
    return { error: `Segments need at least ${minimumSpan} m.` };
  return { span: { from, to } };
}

const km = (metres: number) => String(Number((metres / 1000).toFixed(2)));
export const spanName = ({ from, to }: Span) => `${km(from)}–${km(to)} km`;

export function spanSummary(run: Run, { from, to }: Span, paceScale = 1000) {
  const time =
    (to >= run.distance ? run.points.at(-1)!.t : sample(run, "d", to).t) -
    (from <= 0 ? run.points[0].t : sample(run, "d", from).t);
  const metres = to - from;
  return {
    length: Math.round(metres) + " m",
    pace: `${clock(time)} · ${clock((time * paceScale) / metres)}/${paceScale === 1000 ? "km" : "mi"}`,
  };
}

/** Thin a route for drawing, keeping full detail around a zoomed span. */
export function trace(points: Point[], limit: number, focus?: Span) {
  const step = Math.ceil(points.length / limit);
  const pad = focus ? focus.to - focus.from : 0;
  const near = (p: Point) =>
    !!focus && p.d >= focus.from - pad && p.d <= focus.to + pad;
  const fine = focus
    ? Math.max(1, Math.ceil(points.filter(near).length / limit))
    : 1;
  return points.filter(
    (p, i) =>
      i % step === 0 || i === points.length - 1 || (i % fine === 0 && near(p)),
  );
}

/** The drawn part of a route, with exact interpolated boundaries. */
export function slice(run: Run, points: Point[], { from, to }: Span) {
  return [
    sample(run, "d", from),
    ...points.filter((p) => p.d > from && p.d < to),
    sample(run, "d", to),
  ];
}
