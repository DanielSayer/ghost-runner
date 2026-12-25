// Library catalogue regressions (PHASE-1-REFINEMENT §4). Synthetic routes around a
// made-up equatorial origin and invented timestamps; no real runs, names or places.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeRuns } from "../src/library/mergeRuns";
import { compare } from "../src/engine/alignment";
import { track } from "../src/engine/recording";
import type { Fix, Run } from "../src/engine/recording";
import { identity } from "../src/engine/recording";
import { courses, suggestions, editRun } from "../src/library/catalog";
import { bookmark, restore } from "../src/library/replayBookmark";

type XY = [number, number];
const M = 111195;
const DAY = 86_400;
const T0 = 1_600_000_000;

test("manage edits only the selected recording and preserves replay identity", () => {
  const path: XY[] = [
    [0, 0],
    [200, 0],
  ];
  const first = track("Run", fixes(path));
  const second = track("Run", fixes(path, { day: 1 }));
  const saved = [first, second];
  const mark = bookmark([first, second], 12);
  const renamed = editRun(saved, {
    action: "rename",
    run: first,
    name: "  Park  ",
  });
  assert.equal(renamed[0].name, "Park");
  assert.equal(first.name, "Run");
  assert.equal(identity(renamed[0]), identity(first));
  assert.equal(restore(renamed, mark)?.pair[0], renamed[0]);
  assert.equal(
    editRun(saved, { action: "rename", run: first, name: "   " }),
    saved,
  );
  assert.equal(editRun(renamed, { action: "delete", run: first }), renamed);
  const remaining = editRun(renamed, { action: "delete", run: renamed[0] });
  assert.deepEqual(remaining, [second]);
  assert.equal(restore(remaining, mark), undefined);
});

type Opts = {
  day?: number; // recording day offset from T0
  pace?: number; // s per metre
  shift?: XY; // constant GPS offset, m
  origin?: XY; // route origin, m
  session?: { start?: number; elapsed?: number };
};

// Walk a polyline at constant pace, one fix every 5 m.
function fixes(path: XY[], o: Opts = {}): Fix[] {
  const { day = 0, pace = 0.3, shift = [0, 0], origin = [0, 0] } = o;
  const t0 = T0 + day * DAY;
  const out: Fix[] = [];
  let d = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i],
      [bx, by] = path[i + 1],
      len = Math.hypot(bx - ax, by - ay),
      n = Math.max(1, Math.round(len / 5));
    for (let k = i ? 1 : 0; k <= n; k++) {
      if (k) d += len / n;
      const f = k / n;
      out.push({
        lat: (ay + f * (by - ay) + shift[1] + origin[1]) / M,
        lon: (ax + f * (bx - ax) + shift[0] + origin[0]) / M,
        t: t0 + d * pace,
      });
    }
  }
  return out;
}
const run = (name: string, path: XY[], o: Opts = {}) =>
  track(name, fixes(path, o), o.session);

const loop: XY[] = [
  [0, 0],
  [400, 0],
  [400, 400],
  [0, 400],
  [0, 0],
];
// Same length and start, opposite direction: diverges from `loop`.
const mirror: XY[] = [
  [0, 0],
  [-400, 0],
  [-400, 400],
  [0, 400],
  [0, 0],
];
const line: XY[] = [
  [0, 0],
  [2000, 0],
];
const away: XY = [50_000, 50_000];

// Square course on four days, plus two unrelated courses.
const loopOld = run("loop", loop, { day: 0, pace: 0.33 });
const loopFast = run("loop", loop, { day: 3, pace: 0.27, shift: [3, -2] });
const loopMid = run("loop", loop, { day: 7, pace: 0.3 });
const loopNew = run("loop", loop, { day: 10, pace: 0.31, shift: [-2, 2] });
const lineA = run("line", line, { day: 1, pace: 0.25, origin: away });
const lineB = run("line", line, { day: 5, pace: 0.26, origin: away });
const mirrorRun = run("loop", mirror, { day: 2, pace: 0.2 }); // fastest overall
const all = [lineA, loopMid, mirrorRun, loopOld, loopNew, lineB, loopFast];

const has = (list: Run[], r: Run) => list.some((x) => x === r);

// --- courses -------------------------------------------------------------

test("courses: every run appears exactly once", () => {
  const groups = courses(all);
  const seen = groups.flatMap((g) => g.runs);
  assert.equal(seen.length, all.length);
  for (const r of all)
    assert.equal(seen.filter((x) => x === r).length, 1, r.name);
});

test("courses: same course grouped, different courses separated", () => {
  const groups = courses(all);
  const of = (r: Run) => groups.find((g) => has(g.runs, r))!;
  const square = of(loopMid);
  for (const r of [loopOld, loopFast, loopNew]) assert.equal(of(r), square);
  assert.equal(of(lineA), of(lineB));
  assert.notEqual(of(lineA), square);
  // Same name, start point and length is not enough.
  assert.notEqual(of(mirrorRun), square);
  assert.equal(of(mirrorRun).runs.length, 1);
});

test("courses: runs in a group are pairwise compatible", () => {
  for (const g of courses(all))
    for (const a of g.runs)
      for (const b of g.runs)
        if (a !== b) assert.ok(compare(a, b).matches, compare(a, b).reason);
});

test("courses: newest first and best is the fastest duration", () => {
  for (const g of courses(all)) {
    for (let i = 1; i < g.runs.length; i++)
      assert.ok(g.runs[i - 1].start >= g.runs[i].start);
    assert.equal(g.best, Math.min(...g.runs.map((r) => r.duration)));
  }
  const square = courses(all).find((g) => has(g.runs, loopMid))!;
  assert.deepEqual(square.runs, [loopNew, loopMid, loopFast, loopOld]);
  assert.equal(square.best, loopFast.duration);
});

test("courses: empty library and input left untouched", () => {
  assert.deepEqual(courses([]), []);
  const input = [...all];
  courses(input);
  assert.deepEqual(input, all);
});

// --- suggestions ---------------------------------------------------------

test("suggestions: fastest compatible and most recent strictly earlier", () => {
  const s = suggestions(loopMid, all);
  assert.equal(s.fastest, loopFast);
  assert.equal(s.previous, loopFast); // day 3 is latest before day 7
  const n = suggestions(loopNew, all);
  assert.equal(n.fastest, loopFast);
  assert.equal(n.previous, loopMid);
});

test("suggestions: never the runner, another course or a later run", () => {
  for (const you of [loopOld, loopFast, loopMid, loopNew]) {
    const s = suggestions(you, all);
    for (const r of [s.fastest, s.previous]) {
      if (!r) continue;
      assert.notEqual(r, you);
      assert.ok(!has([lineA, lineB, mirrorRun], r));
      assert.ok(compare(you, r).matches);
    }
    if (s.previous) assert.ok(s.previous.start < you.start);
  }
  assert.equal(suggestions(loopOld, all).previous, undefined);
  // Fastest of the rest when the runner is already fastest.
  assert.equal(suggestions(loopFast, all).fastest, loopMid);
});

test("suggestions: equal start is not previous", () => {
  const twin = run("loop", loop, { day: 7, pace: 0.32, shift: [2, 2] });
  const s = suggestions(loopMid, [twin, loopMid]);
  assert.equal(s.previous, undefined);
  assert.equal(s.fastest, twin);
});

test("suggestions: nothing compatible", () => {
  const none = suggestions(loopMid, []);
  assert.equal(none.fastest, undefined);
  assert.equal(none.previous, undefined);
  const s = suggestions(loopMid, [loopMid, lineA, mirrorRun]);
  assert.equal(s.fastest, undefined);
  assert.equal(s.previous, undefined);
});

// --- bookmark / restore --------------------------------------------------

const roundTrip = (v: unknown) => JSON.parse(JSON.stringify(v));

test("bookmark: serialisable, compact, restores the same pair and time", () => {
  const b = bookmark([loopMid, loopOld], 123.5);
  assert.deepEqual(roundTrip(b), b);
  // Must not copy whole tracks into storage.
  assert.ok(
    JSON.stringify(b).length < JSON.stringify([loopMid, loopOld]).length / 2,
  );
  const r = restore(all, roundTrip(b))!;
  assert.ok(r);
  assert.equal(r.pair[0], loopMid);
  assert.equal(r.pair[1], loopOld);
  assert.equal(r.time, 123.5);
});

test("restore: preserves swapped order", () => {
  const r = restore(all, roundTrip(bookmark([loopOld, loopMid], 10)))!;
  assert.equal(r.pair[0], loopOld);
  assert.equal(r.pair[1], loopMid);
});

test("restore: clamps time into the replay", () => {
  const pair: [Run, Run] = [loopMid, loopOld];
  const end = Math.max(loopMid.duration, loopOld.duration);
  const at = (t: number) => restore(all, roundTrip(bookmark(pair, t)))?.time;
  assert.equal(at(-30), 0);
  assert.equal(at(0), 0);
  assert.equal(at(end), end);
  assert.equal(at(end + 1e6), end);
  for (const t of [NaN, Infinity, -Infinity]) {
    const v = restore(all, { ...roundTrip(bookmark(pair, 1)), time: t });
    if (v) assert.ok(Number.isFinite(v.time) && v.time >= 0 && v.time <= end);
  }
});

test("restore: stale when either run was deleted", () => {
  const b = roundTrip(bookmark([loopMid, loopOld], 50));
  assert.equal(
    restore(
      all.filter((r) => r !== loopOld),
      b,
    ),
    undefined,
  );
  assert.equal(
    restore(
      all.filter((r) => r !== loopMid),
      b,
    ),
    undefined,
  );
  assert.equal(restore([], b), undefined);
});

test("restore: incompatible pair is invalid", () => {
  for (const pair of [
    [loopMid, mirrorRun],
    [loopMid, lineA],
  ] as [Run, Run][])
    assert.equal(restore(all, roundTrip(bookmark(pair, 5))), undefined);
});

test("restore: malformed values are invalid, not thrown", () => {
  const good = roundTrip(bookmark([loopMid, loopOld], 5));
  const bad: unknown[] = [
    undefined,
    null,
    0,
    "pair",
    [],
    {},
    { time: 5 },
    { ...good, time: "5" },
    // Corrupt each stored field in turn, whatever the format names it.
    ...Object.keys(good)
      .filter((k) => k !== "time")
      .flatMap((k) => [null, "x", [], {}].map((v) => ({ ...good, [k]: v }))),
  ];
  for (const v of bad) assert.equal(restore(all, v), undefined);
});

// Same name, start time, duration, distance and fix count; coordinates differ by 3 m.
test("restore: identity collision never substitutes a different recording", () => {
  const original = run("loop", loop, { day: 7, pace: 0.3 });
  const clash = run("loop", loop, { day: 7, pace: 0.3, shift: [3, 0] });
  assert.equal(clash.name, original.name);
  assert.equal(clash.start, original.start);
  assert.equal(clash.duration, original.duration);
  assert.equal(clash.points.length, original.points.length);
  assert.ok(compare(clash, loopOld).matches);

  const b = roundTrip(bookmark([original, loopOld], 40));
  const both = restore([clash, loopOld, original], b)!;
  assert.equal(both.pair[0], original);
  assert.equal(restore([clash, loopOld], b), undefined);

  // Both stay distinct in the catalogue.
  const seen = courses([clash, original, loopOld]).flatMap((g) => g.runs);
  assert.ok(has(seen, clash) && has(seen, original));
});

// Legacy saves lack gpsStart/session and use fix-relative time. A refresh from the
// same file with watch session data must keep the saved pair resumable.
test("restore: bookmark survives legacy refresh", () => {
  const raw = fixes(loop, { day: 12, pace: 0.29 });
  const fresh = track("refresh", raw, {
    start: raw[0].t - 4,
    elapsed: raw[raw.length - 1].t - raw[0].t + 6,
  });
  assert.ok(fresh.watchTime);
  const {
    gpsStart: _a,
    gpsEnd: _b,
    session: _c,
    watchTime: _d,
    ...rest
  } = track("saved name", raw);
  const legacy: Run = rest;
  assert.equal(identity(legacy), identity(fresh));
  assert.deepEqual(mergeRuns([fresh], [legacy]), [fresh]);
  assert.equal(mergeRuns([legacy], [roundTrip(legacy)])[0], legacy);
  assert.equal(mergeRuns([legacy], [roundTrip(legacy)]).length, 1);

  const b = roundTrip(bookmark([legacy, loopOld], 60));
  const refreshed = mergeRuns([legacy, loopOld], [fresh]);
  assert.equal(refreshed.length, 2);
  const updated = refreshed.find((r) => r !== loopOld)!;
  assert.equal(updated.name, "saved name");
  assert.equal(updated.gpsStart, raw[0].t);

  const r = restore(refreshed, b)!;
  assert.ok(r, "legacy bookmark should resume after refresh");
  assert.equal(r.pair[0], updated);
  assert.equal(r.pair[1], loopOld);
  assert.equal(r.time, 60);

  // A bookmark made after refresh restores too.
  const after = restore(refreshed, roundTrip(bookmark([updated, loopOld], 60)));
  assert.equal(after?.pair[0], updated);
});

test("a recording cannot race itself after restore", () => {
  assert.equal(restore(all, bookmark([loopMid, loopMid], 5)), undefined);
});
