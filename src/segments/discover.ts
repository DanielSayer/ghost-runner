import { offset, Point, projectNear, Run, sample } from "../engine/race";
import { Crossing } from "../engine/effort";
import { findEfforts } from "../engine/segmentMatch";
import { identity } from "../library/catalog";
import { definition, isLoop, metres, Result, Route, Segment } from "./model";

const stride = 20;
const minLoop = 140;
const minPath = 400;
// Matching every activity is the expensive part. Rank shared paths first and
// only verify the most promising, however many visits are saved.
const maxAttempts = 24;
// Leave room for both complete courses and the stretches many visits share.
const maxPaths = 12;

type Span = { from: number; to: number };
// The closest approach of one pass along a recording.
type Pass = { d: number; error: number };

function separation(a: Point, b: Point) {
  const { x, y } = offset(a, b);
  return Math.hypot(x, y);
}

// Index coarse anchors once. The full-resolution matcher must still verify
// both suggestions and saved segments, including their direction of travel.
function build(run: Run) {
  const cells = new Map<number, Point[]>();
  const points: Point[] = [];
  const scale = Math.cos((run.points[0].lat * Math.PI) / 180);
  const row = (p: Point) => Math.floor((p.lat * 111195) / 40);
  const column = (p: Point) => Math.floor((p.lon * 111195 * scale) / 40);
  const key = (x: number, y: number) => x * 2 ** 22 + y;
  for (let d = 0; d < run.distance; d += stride) {
    const p = sample(run, "d", d);
    points.push(p);
    const k = key(row(p), column(p));
    const group = cells.get(k);
    if (group) group.push(p);
    else cells.set(k, [p]);
  }
  // Within at least 40 m, a cheap way to rule an activity out.
  function visits(p: Point) {
    const x = row(p),
      y = column(p);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        if (cells.has(key(i, j))) return true;
    return false;
  }
  function passes(p: Point): Pass[] {
    const x = row(p),
      y = column(p),
      close: Pass[] = [];
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const a of cells.get(key(i, j)) ?? []) {
          const error = separation(a, p);
          if (error < 24) close.push({ d: a.d, error });
        }
    close.sort((a, b) => a.d - b.d);
    const found: Pass[] = [];
    let last = -Infinity;
    for (const a of close) {
      if (a.d - last > stride * 2) found.push(a);
      else if (a.error < found[found.length - 1].error)
        found[found.length - 1] = a;
      last = a.d;
    }
    return found;
  }
  return { run, points, visits, passes };
}
type Index = ReturnType<typeof build>;
const indexes = new WeakMap<Run, Index>();
function index(run: Run) {
  let found = indexes.get(run);
  if (!found) indexes.set(run, (found = build(run)));
  return found;
}
function* prepare(runs: Run[]): Generator<void, Index[]> {
  const tracks: Index[] = [];
  for (const run of [...runs].sort((a, b) => b.start - a.start)) {
    tracks.push(index(run));
    yield;
  }
  return tracks;
}

function candidate(source: Run, { from, to }: Span, kind: string): Route {
  // Label opposite approaches on the reference run even when both the
  // thumbnail and the rounded distance look identical.
  if (kind === "shared path") {
    if (from <= 60) kind = "near the start";
    else if (source.distance - to <= 60) kind = "near the finish";
  }
  return {
    ...definition(source, { from, to }, metres(to - from) + " " + kind),
    source,
  };
}

// How closely the ground after one crossing repeats after the next. Returning
// to a point alone could be a junction or a turnaround.
function repeats(run: Run, from: number, to: number) {
  const length = to - from;
  let total = 0,
    wide = 0,
    n = 0;
  for (let f = 0.1; f < 0.95; f += 0.1) {
    const expected = to + f * length;
    if (expected > run.distance) break;
    const slack = 15 + length * 0.05;
    const { error } = projectNear(
      sample(run, "d", from + f * length),
      expected,
      run,
      expected - slack,
      expected + slack,
    );
    total += error;
    if (error > 25) wide++;
    n++;
  }
  return n >= 7 && wide <= 1 && total / n <= 15 ? total / n : undefined;
}

// Move the finish line to the closest return near one expected lap length.
function close(run: Run, from: number, length: number) {
  const slack = 15 + length * 0.05;
  const hit = projectNear(
    sample(run, "d", from),
    from + length,
    run,
    from + length - slack,
    from + length + slack,
  );
  if (hit.error > Math.min(20, length * 0.09) || hit.d - from < minLoop) return;
  const drift = repeats(run, from, hit.d);
  return drift == null
    ? undefined
    : { from, to: hit.d, score: hit.error + drift };
}

type Lap = Span & { hits: number; end: number };
// Of the gates just after a distance, keep the one that completes most laps.
// Prefer an early, tight closure so the approach stays outside the circuit.
function* gate(
  run: Run,
  start: number,
  length: number,
): Generator<void, Lap | undefined> {
  let best: Lap | undefined,
    lowest = Infinity;
  for (let shift = 0; shift <= 60; shift += 10) {
    const lap = close(run, start + shift, length);
    if (!lap) continue;
    const all = findEfforts(run, lap, run);
    const hits = all.filter((e) => !e.uncertain).length,
      cost = lap.score + 0.1 * shift;
    if (
      hits > 1 &&
      (!best || hits > best.hits || (hits === best.hits && cost < lowest))
    ) {
      best = { from: lap.from, to: lap.to, hits, end: all[all.length - 1].to };
      lowest = cost;
    }
    yield;
  }
  return best;
}

// The next repeated circuit at or after a distance. Noise can hide the first
// return, so also try whole fractions of whatever period is found.
function* circuit(
  { points, passes, run }: Index,
  start: number,
  known: Span[],
): Generator<void, Lap | undefined> {
  let n = 0;
  for (const p of points) {
    if (p.d < start || known.some((z) => p.d >= z.from - 40 && p.d < z.to - 20))
      continue;
    if (++n % 20 === 0) yield;
    // Cheaply drop turnarounds and crossings, which soon head elsewhere.
    const onward = (from: number, ahead: number) =>
      points[Math.round(from / stride) + ahead];
    const returns = passes(p).filter(
      (a) =>
        a.d - p.d >= minLoop &&
        [3, 6].every((ahead) => {
          const x = onward(p.d, ahead),
            y = onward(a.d, ahead);
          return x && y && separation(x, y) < 60;
        }),
    );
    let lap: Lap | undefined;
    for (const a of returns.slice(0, 6)) {
      lap = yield* gate(run, p.d, a.d - p.d);
      if (lap) break;
    }
    if (!lap) continue;
    for (let k = 6; k > 1; k--) {
      const length = (lap.to - lap.from) / k;
      if (length < minLoop) continue;
      const shorter = yield* gate(run, p.d, length);
      if (shorter && shorter.hits > lap.hits) return shorter;
    }
    return lap;
  }
}

// Stretches of a run spent on two or more consecutive laps.
function lapping(run: Run, results: Result[]) {
  const zones: Span[] = [];
  for (const { route, efforts } of results) {
    if (!isLoop(route)) continue;
    let zone: Span | undefined,
      laps = 0;
    for (const e of efforts) {
      if (e.source !== run) continue;
      if (zone && e.from - zone.to < 30) {
        zone.to = Math.max(zone.to, e.to);
        if (++laps === 2) zones.push(zone);
      } else {
        zone = { from: e.from, to: e.to };
        laps = 1;
      }
    }
  }
  zones.sort((a, b) => a.from - b.from);
  const merged: Span[] = [];
  for (const z of zones) {
    const last = merged[merged.length - 1];
    if (last && z.from <= last.to) last.to = Math.max(last.to, z.to);
    else merged.push({ ...z });
  }
  return merged;
}

// Laps already have their own segment, so look at the way there and back. A few
// laps within a much longer course do not split it.
function regions(run: Run, results: Result[]) {
  const zones = lapping(run, results);
  const laps = zones.reduce((sum, z) => sum + z.to - z.from, 0);
  if (laps < run.distance * 0.25) return [{ from: 0, to: run.distance }];
  const between: Span[] = [];
  let from = 0;
  for (const z of [...zones, { from: run.distance, to: run.distance }]) {
    if (z.from - from >= minPath) between.push({ from, to: z.from });
    from = z.to;
  }
  return between;
}

function certain(source: Run, span: Span, other: Run) {
  return findEfforts(source, span, other).some((e) => !e.uncertain);
}

// Paths part gradually and noise can hide a line. Trim the ends until the other
// run clearly crosses both.
function tighten(source: Run, { from, to }: Span, other: Run) {
  for (let trim = 0; trim <= 60; trim += 15) {
    const span = { from: from + trim, to: to - trim };
    const hits = findEfforts(source, span, other);
    if (hits.some((e) => !e.uncertain)) return span;
    if (!trim && !hits.length) return;
  }
}

// Which part of a region has the other run nearby, in either direction.
function coverage(a: Index, b: Index, region: Span) {
  let near = 0,
    total = 0,
    gap = 0,
    streak = 0,
    longest = 0;
  for (const p of a.points) {
    if (p.d < region.from || p.d > region.to) continue;
    total++;
    if (b.visits(p)) {
      near++;
      gap = 0;
      longest = Math.max(longest, ++streak);
    } else if (++gap > 5) streak = 0;
  }
  return { share: near / (total || 1), longest: longest * stride };
}

// Follow the same ground through distance drift. After a noisy stretch or a
// jittery stop, only rejoin further along the other run.
function follow(a: Index, b: Index, from: number, pass: Pass, limit: number) {
  const pieces: Span[] = [];
  let last = pass.d,
    met = from,
    piece = { from, to: from };
  for (let d = from; d <= limit; d += stride) {
    const point = sample(a.run, "d", d);
    const expected = d > from ? last + stride : last;
    const hit = projectNear(point, expected, b.run, last - 10, expected + 25);
    if (hit.error <= 20) {
      last = Math.max(last, hit.d);
      met = d;
      if (hit.error <= 15) piece.to = d;
      continue;
    }
    const again = b
      .passes(point)
      .find((q) => q.d >= last - 10 && q.d <= last + d - met + 500);
    if (again) {
      pieces.push(piece);
      piece = { from: d, to: d };
      last = again.d;
      met = d;
    } else if (d - met > 100) break;
  }
  pieces.push(piece);
  return pieces;
}

function* shared(a: Index, b: Index, region: Span): Generator<void, Span[]> {
  const near = coverage(a, b, region);
  if (near.longest < minPath) return [];
  // A complete course beats its pieces, even if noise would break it up.
  if (near.share > 0.9) {
    const whole = tighten(a.run, region, b.run);
    yield;
    if (whole) return [whole];
  }
  const spans: Span[] = [];
  const limit = region.to;
  for (let d = region.from; d + minPath <= limit; d += stride) {
    let best: Span[] = [],
      end = d;
    for (const pass of b.passes(sample(a.run, "d", d)).slice(0, 8)) {
      const pieces = follow(a, b, d, pass, limit);
      const to = pieces[pieces.length - 1].to;
      if (to > end) {
        end = to;
        best = pieces;
      }
      if (end > limit - stride) break;
    }
    if (end === d) continue;
    yield;
    // Bridged gaps need proof. Otherwise fall back to the pieces between them.
    const all = { from: d, to: limit - end < stride ? limit : end };
    const joined =
      best.length === 1 ||
      (all.to - all.from >= minPath && certain(a.run, all, b.run));
    for (const s of joined ? [all] : best)
      if (s.to - s.from >= minPath) spans.push(s);
    d = Math.max(d, end - stride);
    yield;
  }
  return spans;
}

function* resolve(route: Route, tracks: Index[]): Generator<void, Result> {
  const efforts: Crossing[] = [];
  const marks = Array.from({ length: 9 }, (_, i) =>
    sample(route.source, "d", route.from + ((route.to - route.from) * i) / 8),
  );
  for (const t of tracks) {
    if (
      t.run !== route.source &&
      (!t.visits(marks[0]) || marks.filter((p) => !t.visits(p)).length > 1)
    )
      continue;
    for (const hit of findEfforts(route.source, route, t.run))
      efforts.push({ ...hit, source: t.run });
    yield;
  }
  return { route, efforts };
}

/** Whether results already hold this stretch, or the circuit it repeats. */
export function duplicate(s: Route, results: Result[]): boolean {
  const d = s.to - s.from,
    ends = Math.max(35, Math.min(120, d * 0.08)),
    loop = isLoop(s);
  return results.some(({ route, efforts }) => {
    const own = efforts.filter((e) => e.source === s.source);
    if (
      own.some(
        (e) => Math.abs(e.from - s.from) < ends && Math.abs(e.to - s.to) < ends,
      )
    )
      return true;
    if (!loop || !isLoop(route)) return false;
    // Any gate on the same circuit will do. Several laps are only a duplicate
    // when that many of the shorter lap actually cover them.
    const over = own.filter(
      (e) => Math.min(e.to, s.to) - Math.max(e.from, s.from) > 0,
    );
    if (!over.length) return false;
    const lap = over.reduce((sum, e) => sum + e.to - e.from, 0) / over.length,
      laps = Math.round(d / lap),
      covered = over.reduce(
        (sum, e) => sum + Math.min(e.to, s.to) - Math.max(e.from, s.from),
        0,
      );
    return (
      laps > 0 &&
      Math.abs(d - laps * lap) < lap * 0.15 &&
      covered > d * (laps > 1 ? 0.8 : 0.4)
    );
  });
}

function* match(
  runs: Run[],
  saved: Segment[],
  tracks: Index[],
): Generator<void, Result[]> {
  const results: Result[] = [];
  if (!saved.length) return results;
  const sources = new Map<string, Run>();
  for (const run of runs) {
    sources.set(identity(run), run);
    yield;
  }
  for (const s of saved) {
    const source = sources.get(s.sourceId);
    if (source && s.to <= source.distance + 1e-6)
      results.push(yield* resolve({ ...s, source }, tracks));
  }
  return results;
}
/** Only match saved segments, without looking for new ones. */
export function* resolveSaved(
  runs: Run[],
  saved: Segment[],
): Generator<void, Result[]> {
  return yield* match(runs, saved, yield* prepare(runs));
}

function visitors(result: Result) {
  return new Set(result.efforts.map((e) => e.source)).size;
}
const proven = (result: Result) =>
  result.efforts.filter((e) => !e.uncertain).length >= 2;

function* findLoops(
  tracks: Index[],
  saved: Result[],
): Generator<void, Result[]> {
  const loops: Result[] = [];
  for (const t of tracks) {
    // Laps recognised from another visit need no second search.
    let known = lapping(t.run, loops),
      from = 0;
    for (;;) {
      const lap = yield* circuit(t, from, known);
      if (!lap) break;
      from = lap.end - stride;
      const route = candidate(t.run, lap, "loop");
      if (duplicate(route, [...saved, ...loops])) continue;
      const result = yield* resolve(route, tracks);
      if (proven(result)) loops.push(result);
    }
    yield;
  }
  // A later visit may reveal the single lap behind an earlier multiple.
  return loops.filter(
    (r) =>
      !loops.some(
        (other) =>
          other.route.to - other.route.from <
            (r.route.to - r.route.from) * 0.7 && duplicate(r.route, [other]),
      ),
  );
}

// Allow for ends trimmed to a clear crossing.
function complete(run: Run, s: Span) {
  return s.from <= 60 && s.to >= run.distance - 60;
}
type Shared = Span & { source: Index; others: Set<Index>; score: number };
function* findPaths(
  tracks: Index[],
  saved: Result[],
  loops: Result[],
): Generator<void, Result[]> {
  // Shorter references find complete courses within longer activities.
  const ordered = [...tracks].sort((a, b) => a.run.distance - b.run.distance);
  // Repeat visits to one course share everything, so compare just one of them.
  const groups: Index[][] = [];
  for (const t of ordered) {
    let home: Index[] | undefined;
    for (const g of groups) {
      const { run } = g[0],
        whole = { from: 0, to: run.distance };
      if (run.distance < t.run.distance * 0.93) continue;
      if (coverage(g[0], t, whole).share > 0.9) {
        if (findEfforts(run, whole, t.run).length) home = g;
        yield;
      }
      if (home) break;
    }
    if (home) home.push(t);
    else groups.push([t]);
    yield;
  }

  const spans: Shared[] = [];
  for (let i = 0; i < groups.length; i++) {
    const [a, ...same] = groups[i];
    const mine: Shared[] = [];
    for (const region of regions(a.run, [...saved, ...loops])) {
      if (same.length)
        mine.push({ ...region, source: a, others: new Set(same), score: 0 });
      for (const group of groups.slice(i + 1)) {
        for (const s of yield* shared(a, group[0], region))
          mine.push({ ...s, source: a, others: new Set(group), score: 0 });
        yield;
      }
    }
    // Everyone who covered a longer stretch also covered this one.
    for (const s of mine) {
      const all = new Set(s.others);
      for (const o of mine)
        if (o.from <= s.from + 35 && o.to >= s.to - 35)
          for (const t of o.others) all.add(t);
      const whole = complete(a.run, s);
      s.score = (all.size + 1) * (s.to - s.from) * (whole ? 3 : 1);
    }
    spans.push(...mine);
    yield;
  }
  spans.sort((a, b) => b.score - a.score);

  const paths: Result[] = [];
  const attempts = [0, 0],
    kept = [0, 0];
  for (const s of spans) {
    const { run } = s.source;
    const whole = complete(run, s);
    const group = whole ? 0 : 1;
    if (attempts[group] >= maxAttempts || kept[group] >= maxPaths) continue;
    const kind = whole ? "route" : "shared path";
    const existing = [...saved, ...loops, ...paths];
    yield;
    if (duplicate(candidate(run, s, kind), existing)) continue;
    attempts[group]++;
    const [other] = s.others;
    const route = candidate(run, tighten(run, s, other.run) ?? s, kind);
    yield;
    const result = yield* resolve(route, tracks);
    if (!proven(result)) continue;
    // Part of a longer suggestion is only useful if more visits share it, and a
    // slightly longer one is not worth fewer visits.
    const count = visitors(result),
      length = s.to - s.from;
    const redundant = paths.some((p) =>
      p.efforts.some((e) => {
        if (e.source !== run) return false;
        const inside = e.from <= s.from + 35 && e.to >= s.to - 35,
          around = s.from <= e.from + 35 && s.to >= e.to - 35;
        return (
          (inside && count <= visitors(p)) ||
          (around && length < (e.to - e.from) * 1.25 && count <= visitors(p))
        );
      }),
    );
    if (whole || !redundant) {
      paths.push(result);
      kept[group]++;
    }
  }
  return paths;
}

// Yield between searches so the caller can budget work by frame and cancel
// a stale scan on import. Only keep verified results, never whole alignments.
export function* scan(
  runs: Run[],
  saved: Segment[],
): Generator<void, Result[]> {
  const tracks = yield* prepare(runs);
  const kept = yield* match(runs, saved, tracks);
  const loops = yield* findLoops(tracks, kept);
  const paths = yield* findPaths(tracks, kept, loops);
  return [...kept, ...loops, ...paths];
}
