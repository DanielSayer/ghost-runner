import { offset, Point, projectNear, Run, sample } from "../engine/race";
import { findEfforts } from "../engine/segmentMatch";
import { identity } from "../library/catalog";
import { definition, isLoop, metres, Result, Route, Segment } from "./model";

const stride = 20;
function separation(a: Point, b: Point) {
  const { x, y } = offset(a, b);
  return Math.hypot(x, y);
}

// Index coarse anchors once. The full-resolution matcher must still verify
// both suggestions and saved segments, including their direction of travel.
function index(run: Run) {
  const cells = new Map<string, Point[]>();
  const points: Point[] = [];
  const scale = Math.cos((run.points[0].lat * Math.PI) / 180);
  function cell(p: Point) {
    return [
      Math.floor((p.lat * 111195) / 40),
      Math.floor((p.lon * 111195 * scale) / 40),
    ];
  }
  for (let d = 0; d < run.distance; d += stride) {
    const p = sample(run, "d", d);
    points.push(p);
    const key = cell(p).join(",");
    let group = cells.get(key);
    if (!group) cells.set(key, (group = []));
    group.push(p);
  }
  function near(p: Point) {
    const [x, y] = cell(p);
    const anchors: Point[] = [];
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++) {
        const group = cells.get(i + "," + j);
        if (group)
          for (const a of group) if (separation(a, p) < 24) anchors.push(a);
      }
    return anchors;
  }
  return { run, points, near };
}
type Index = ReturnType<typeof index>;

function candidate(source: Run, from: number, to: number, kind: string): Route {
  return {
    ...definition(source, { from, to }, metres(to - from) + " " + kind),
    source,
  };
}

// A return to the same point alone could be a crossing or a turnaround.
// Check the next leg, then refine the first common gate near the entry.
function* circuits({ points, near, run }: Index) {
  let skip = 0;
  for (const p of points) {
    if (p.d < skip) continue;
    const returning = near(p)
      .filter((a) => a.d - p.d >= 140 && a.d + 100 <= run.distance)
      .sort((a, b) => a.d - b.d);
    for (const a of returning.slice(0, 6)) {
      let best = Infinity,
        from = 0,
        to = 0;
      for (let d = Math.max(0, p.d - 10); d <= p.d + 30; d += 2) {
        const start = sample(run, "d", d);
        const expected = a.d + d - p.d;
        const hit = projectNear(
          start,
          expected,
          run,
          expected - 30,
          expected + 30,
        );
        const length = hit.d - d;
        if (
          hit.error > 12 ||
          length < 150 ||
          hit.d + length * 0.9 > run.distance
        )
          continue;
        const miss = [40, 90, length * 0.75].map((step) =>
          separation(
            sample(run, "d", d + step),
            sample(run, "d", hit.d + step),
          ),
        );
        if (Math.max(...miss) > 20) continue;
        const score = hit.error + Math.max(...miss) + 0.05 * (d - p.d);
        if (score < best) {
          best = score;
          from = d;
          to = hit.d;
        }
      }
      if (!Number.isFinite(best)) continue;
      const s = candidate(run, from, to, "loop");
      const hits = findEfforts(run, s, run);
      if (hits.length < 2) continue;
      yield s;
      skip = hits.at(-1)!.to - 20;
      break;
    }
  }
}

// Follow the same ground through distance drift. Stop at a sustained
// departure, so two separate shared paths never become one long segment.
function* overlaps(a: Index, b: Index) {
  const source = a.run,
    other = b.run;
  let skip = 0;
  for (const p of a.points) {
    if (p.d < skip || p.d + 400 > source.distance) continue;
    let end = p.d;
    for (const q of b.near(p).slice(0, 8)) {
      let expected = q.d;
      for (let d = p.d; d <= source.distance; d += stride) {
        const point = sample(source, "d", d);
        const hit = projectNear(
          point,
          expected,
          other,
          Math.max(0, expected - 22),
          expected + 22,
        );
        if (
          hit.error > 15 ||
          Math.abs(hit.d - expected) > 22 ||
          (d > p.d && hit.d < expected - 16)
        )
          break;
        end = Math.max(end, d);
        expected = hit.d + stride;
        if (expected > other.distance + 8) break;
      }
      if (end >= source.distance - stride) break;
    }
    if (end - p.d < 400) continue;
    skip = end;
    const to = source.distance - end < stride ? source.distance : end;
    yield candidate(
      source,
      p.d,
      to,
      p.d === 0 && to === source.distance ? "route" : "shared path",
    );
  }
}

function* resolve(route: Route, tracks: Index[]): Generator<void, Result> {
  const efforts: Result["efforts"] = [];
  const start = sample(route.source, "d", route.from);
  for (const t of tracks) {
    if (t.run !== route.source && !t.near(start).length) continue;
    for (const hit of findEfforts(route.source, route, t.run))
      efforts.push({ ...hit, source: t.run });
    yield;
  }
  return { route, efforts };
}
function duplicate(s: Route, results: Result[]) {
  const d = s.to - s.from;
  return results.some(({ route, efforts }) => {
    const length = route.to - route.from;
    if (Math.abs(length - d) > length * 0.09) return false;
    return efforts.some(
      (e) =>
        e.source === s.source &&
        ((Math.abs(e.from - s.from) < 35 && Math.abs(e.to - s.to) < 35) ||
          (isLoop(s) &&
            isLoop(route) &&
            Math.min(e.to, s.to) - Math.max(e.from, s.from) > d * 0.4)),
    );
  });
}

// Yield between searches so the caller can budget work by frame and cancel
// a stale scan on import. Only keep verified results, never whole alignments.
export function* scan(
  runs: Run[],
  saved: Segment[],
): Generator<void, Result[]> {
  const tracks: Index[] = [];
  for (const run of [...runs].sort((a, b) => b.start - a.start)) {
    tracks.push(index(run));
    yield;
  }
  const results: Result[] = [];
  const sources = new Map(runs.map((r) => [identity(r), r]));
  for (const s of saved) {
    const source = sources.get(s.sourceId);
    if (source && s.to <= source.distance + 1e-6)
      results.push(yield* resolve({ ...s, source }, tracks));
  }
  function* suggest(route: Route) {
    if (duplicate(route, results)) return;
    const result = yield* resolve(route, tracks);
    if (result.efforts.filter((e) => !e.uncertain).length >= 2)
      results.push(result);
  }
  for (const t of tracks) {
    for (const s of circuits(t)) yield* suggest(s);
    yield;
  }
  // Shorter references find complete courses within longer activities.
  const ordered = [...tracks].sort((a, b) => a.run.distance - b.run.distance);
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i];
    for (let j = i + 1; j < ordered.length; j++) {
      const b = ordered[j];
      for (const s of overlaps(a, b)) {
        if (
          results.some(
            (r) =>
              isLoop(r.route) &&
              r.efforts.filter(
                (e) =>
                  e.source === s.source &&
                  e.from >= s.from - 30 &&
                  e.to <= s.to + 30,
              ).length >= 2,
          )
        )
          continue;
        yield* suggest(s);
      }
      yield;
    }
  }
  return results;
}
