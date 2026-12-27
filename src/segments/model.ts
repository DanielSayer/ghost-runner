import type { units } from "../settings/preferences";
import type { Run } from "../engine/recording";
import { metres } from "../engine/geometry";
import { sample } from "../engine/sampling";
import { Crossing } from "../engine/effort";
import { identity } from "../engine/recording";
import { date } from "../library/runLabel";

export type Segment = {
  sourceId: string;
  from: number;
  to: number;
  name: string;
};
export type Route = Segment & { source: Run; kind?: string };
export type Result = { route: Route; efforts: Crossing[] };
export function segmentKey(s: Segment) {
  return [s.sourceId, s.from, s.to].join(":");
}
export function definition(
  source: Run,
  span: { from: number; to: number },
  name: string,
): Segment {
  return {
    sourceId: identity(source),
    from: span.from,
    to: span.to,
    name: name.trim(),
  };
}
export function decodeSegments(raw: string | null): Segment[] {
  if (raw === null) return [];
  const rows = JSON.parse(raw);
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (s) =>
        s &&
        typeof s.name === "string" &&
        s.name.trim() &&
        typeof s.sourceId === "string" &&
        s.sourceId &&
        Number.isFinite(s.from) &&
        Number.isFinite(s.to) &&
        s.from >= 0 &&
        s.to - s.from >= 100 - 1e-6,
    ) ||
    new Set(rows.map(segmentKey)).size !== rows.length
  )
    throw Error("Unreadable saved segments");
  return rows.map(({ sourceId, from, to, name }) => ({
    sourceId,
    from,
    to,
    name,
  }));
}
export function formatSegmentDistance(d: number) {
  return d < 999.5 ? Math.round(d) + " m" : (d / 1000).toFixed(2) + " km";
}
export function discoveredName(
  kind: string,
  length: number,
  format = formatSegmentDistance,
) {
  return format(length) + " " + kind;
}
export function isLoop(s: Route) {
  const distance = metres(
    sample(s.source, "d", s.from),
    sample(s.source, "d", s.to),
  );
  return distance <= Math.min(22, (s.to - s.from) * 0.1);
}
export type Choice = Crossing & { number: number; count: number };
export function duration(c: Crossing) {
  return c.end - c.start;
}
export function label(c: Choice) {
  return (
    date(c.source) +
    " · " +
    (c.count === 1 ? "#" + c.number : c.number + "–" + (c.number + c.count - 1))
  );
}
// A long rest can accumulate GPS metres through jitter. Require the recorded
// path between the two crossings to stay at the gate. Never infer a rest
// from an absence of fixes without marking the whole sequence as uncertain.
function connection(a: Crossing, b: Crossing) {
  if (a.source !== b.source || b.from < a.to - 12) return;
  if (Math.abs(b.from - a.to) <= 12 && b.start - a.end <= 10)
    return { uncertain: false };
  if (b.start <= a.end) return;
  const gate = sample(a.source, "t", a.end);
  const near = (p: typeof gate) => metres(gate, p) <= 20;
  if (!near(sample(b.source, "t", b.start))) return;
  let previous = a.end,
    uncertain = false;
  for (const p of a.source.points) {
    if (p.t <= a.end) continue;
    if (p.t >= b.start) break;
    if (!near(p)) return;
    uncertain ||= p.t - previous > 10;
    previous = p.t;
  }
  return { uncertain: uncertain || b.start - previous > 10 };
}

// Sliding windows include the elapsed time between the outer crossings.
export function windows(efforts: Crossing[], count: number): Choice[] {
  if (count <= 0) return [];
  const choices: Choice[] = [];
  let number = 0,
    consecutive = 0,
    lastEstimate = -1;
  for (let i = 0; i < efforts.length; i++) {
    const last = efforts[i],
      prev = efforts[i - 1];
    number = last.source === prev?.source ? number + 1 : 1;
    const join = count > 1 && prev ? connection(prev, last) : undefined;
    consecutive = join ? consecutive + 1 : 1;
    if (join?.uncertain) lastEstimate = i - 1;
    if (last.uncertain) lastEstimate = i;
    const start = i - count + 1;
    if (consecutive >= count)
      choices.push({
        ...efforts[start],
        to: last.to,
        end: last.end,
        uncertain: lastEstimate >= start,
        number: number - count + 1,
        count,
      });
  }
  return choices;
}
export function best(efforts: Crossing[]) {
  let winner: Crossing | undefined;
  for (const effort of efforts)
    if (!effort.uncertain && (!winner || duration(effort) < duration(winner)))
      winner = effort;
  return winner;
}

export function segmentDistance(route: Segment, u: ReturnType<typeof units>) {
  const metres = route.to - route.from;
  return u.unit === "mi" ? u.distance(metres) : formatSegmentDistance(metres);
}
