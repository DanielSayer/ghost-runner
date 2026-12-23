import { Run, offset, sample } from "../engine/race";
import { Crossing } from "../engine/effort";
import { identity } from "../library/catalog";
import { date } from "../library/runLabel";

export type Segment = {
  sourceId: string;
  from: number;
  to: number;
  name: string;
};
export type Route = Segment & { source: Run };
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
export function metres(d: number) {
  return d < 999.5 ? Math.round(d) + " m" : (d / 1000).toFixed(2) + " km";
}
export function isLoop(s: Route) {
  const { x, y } = offset(
    sample(s.source, "d", s.from),
    sample(s.source, "d", s.to),
  );
  return Math.hypot(x, y) <= Math.min(22, (s.to - s.from) * 0.1);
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
// Windows overlap by design. A break away from the circuit ends a sequence.
// Always take elapsed time from the outer crossings, including rests in between.
export function windows(efforts: Crossing[], count: number): Choice[] {
  const choices: Choice[] = [];
  let number = 0;
  for (let i = 0; i < efforts.length; i++) {
    const first = efforts[i];
    number = first.source === efforts[i - 1]?.source ? number + 1 : 1;
    let last = first,
      uncertain = first.uncertain;
    for (let n = 1; n < count; n++) {
      const next = efforts[i + n];
      if (
        !next ||
        next.source !== first.source ||
        Math.abs(next.from - last.to) > 12 ||
        Math.abs(next.start - last.end) > 10
      )
        break;
      last = next;
      uncertain ||= next.uncertain;
    }
    if (last === efforts[i + count - 1])
      choices.push({
        ...first,
        to: last.to,
        end: last.end,
        uncertain,
        number,
        count,
      });
  }
  return choices;
}
export function best(efforts: Crossing[]) {
  return efforts
    .filter((e) => !e.uncertain)
    .sort((a, b) => duration(a) - duration(b))[0] as Crossing | undefined;
}
