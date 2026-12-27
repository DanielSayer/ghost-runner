// Synthetic straight route with invented times and heart rates.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Crossing } from "../src/engine/effort";
import { track } from "../src/engine/recording";
import type { Run } from "../src/engine/recording";
import {
  effortHeartRate,
  heartRateBands,
  segmentInsights,
  sessionBests,
} from "../src/segments/insights";

function activity(day: number, hr?: (t: number) => number | undefined) {
  return track(
    "synthetic " + day,
    Array.from({ length: 721 }, (_, i) => ({
      lat: 0,
      lon: (15 * i) / 111195,
      t: 1_700_000_000 + day * 86400 + i * 5,
      hr: hr?.(i * 5),
    })),
    { avgHr: 199 },
  );
}
function effort(source: Run, seconds: number, start = 0, uncertain = false) {
  const end = start + seconds;
  return {
    source,
    start,
    end,
    from: start * 3,
    to: end * 3,
    uncertain,
  } satisfies Crossing;
}
const session = (day: number, times: number[], hr?: number) => {
  const run = activity(day, hr == null ? undefined : () => hr);
  return times.map((t, i) => effort(run, t, i * 400));
};

test("no efforts, only uncertain efforts and a single effort", () => {
  assert.equal(segmentInsights([]), undefined);
  assert.equal(segmentInsights([effort(activity(0), 200, 0, true)]), undefined);
  const one = segmentInsights(session(0, [200]))!;
  assert.equal(one.best.best, 200);
  assert.equal(one.recent, undefined);
  assert.equal(one.previous, undefined);
  assert.equal(one.spread, undefined);
});

test("rolling windows contribute only the fastest reliable effort per run", () => {
  const a = activity(0),
    b = activity(1);
  const bestA = effort(a, 600, 120);
  const bestB = effort(b, 610);
  const winners = sessionBests([
    effort(a, 620),
    bestA,
    effort(a, 580, 240, true),
    bestB,
  ]);
  assert.deepEqual(winners, [bestA, bestB]);
  const data = segmentInsights(winners)!;
  assert.equal(data.best.best, 600);
  assert.equal(data.count, 2);
  assert.equal(data.typical, 605);
  assert.equal(data.spread, undefined);
});

test("one session has a median and spread but nothing to compare", () => {
  const data = segmentInsights(session(0, [200, 210, 240]))!;
  assert.equal(data.typical, 210);
  assert.deepEqual(data.spread, { seconds: 10, sessions: 1 });
  assert.equal(data.recent, undefined);
  assert.equal(data.records.length, 1);
});

test("each session counts once, in any input order", () => {
  const efforts = [
    ...session(0, [300]),
    ...session(1, [200, 200, 200, 200, 200, 200]),
    ...session(2, [310]),
  ];
  const data = segmentInsights(efforts)!;
  assert.equal(data.typical, 300);
  assert.equal(data.count, 8);
  assert.deepEqual(segmentInsights([...efforts].reverse()), data);
});

test("progression has one dated best per session and ignores ties", () => {
  const data = segmentInsights([
    ...session(3, [190.4]),
    ...session(1, [205, 195, 190]),
    ...session(0, [200]),
    ...session(4, [180, 185]),
  ])!;
  assert.deepEqual(
    data.records.map((s) => [s.run.name, s.best]),
    [
      ["synthetic 0", 200],
      ["synthetic 1", 190],
      ["synthetic 4", 180],
    ],
  );
  assert.equal(data.best.run.name, "synthetic 4");
});

test("recent best covers the latest half of sessions, up to five", () => {
  const times = [230, 229, 228, 227, 226, 225, 180, 223, 222, 210, 220, 219];
  const all = times.map((time, day) => session(day, [time]));
  const data = segmentInsights(all.flat())!;
  assert.equal(data.best.best, 180);
  assert.equal(data.recent!.count, 5);
  assert.equal(data.recent!.best.best, 210);
  assert.equal(segmentInsights(all.slice(0, 3).flat())!.recent!.count, 1);
});

test("latest and previous are by date, and spread needs three efforts", () => {
  const data = segmentInsights([
    ...session(5, [200, 204, 212]),
    ...session(2, [210, 220]),
    ...session(3, [198, 220, 260]),
  ])!;
  assert.equal(data.latest.median, 204);
  assert.equal(data.latest.spread, 4);
  assert.equal(data.previous!.median, 220);
  assert.equal(data.previous!.spread, 22);
  assert.equal(data.sessions[0].spread, undefined);
  assert.deepEqual(data.spread, { seconds: 13, sessions: 2 });
});

test("uncertain efforts cannot set a best, a session or a band", () => {
  const run = activity(1, () => 150);
  const efforts = [
    ...session(0, [200, 201], 150),
    effort(run, 100, 0, true),
    effort(run, 210, 400, true),
  ];
  const data = segmentInsights(efforts)!;
  assert.equal(data.best.best, 200);
  assert.equal(data.sessions.length, 1);
  const { bands, total } = heartRateBands(efforts);
  assert.deepEqual([bands.length, total], [0, 2]);
});

test("heart rate is weighted by time inside the effort only", () => {
  const run = activity(0, (t) => (t < 200 ? 120 : t <= 400 ? 160 : 190));
  assert.equal(effortHeartRate(effort(run, 200, 200)), 160);
  // Dense samples for half the effort must not outweigh sparse ones.
  const uneven = activity(0, (t) => (t <= 100 ? 140 : 160));
  uneven.points = uneven.points.filter((p) => p.t <= 100 || p.t % 10 === 0);
  assert.equal(Math.round(effortHeartRate(effort(uneven, 200))!), 150);
  // Crossings fall between fixes.
  const ramp = activity(0, (t) => 100 + t / 10);
  assert.ok(Math.abs(effortHeartRate(effort(ramp, 101, 202))! - 125.25) < 1e-6);
});

test("dropouts, sparse traces and very short efforts have no heart rate", () => {
  const steady = activity(0, () => 150);
  assert.equal(effortHeartRate(effort(steady, 29)), undefined);
  assert.equal(effortHeartRate(effort(activity(0), 200)), undefined);
  const partial = activity(0, (t) => (t <= 150 ? 150 : undefined));
  assert.equal(effortHeartRate(effort(partial, 200)), undefined);
  assert.equal(effortHeartRate(effort(partial, 180)), 150);
  const sparse = activity(0, () => 150);
  sparse.points = sparse.points.filter((p) => p.t % 15 === 0);
  assert.equal(effortHeartRate(effort(sparse, 200)), undefined);
});

test("bands need three efforts over two sessions and respect their edges", () => {
  const efforts = [
    ...session(0, [200, 201], 149),
    ...session(1, [202], 140),
    ...session(2, [203, 204, 205], 150),
    ...session(3, [206]),
    ...session(5, [207], 160),
    ...session(6, [208], 169),
  ];
  const heart = heartRateBands(efforts);
  assert.deepEqual(
    heart.bands.map((b) => [b.low, b.efforts.length]),
    [[140, 3]],
  );
  assert.deepEqual([heart.measured, heart.total, heart.short], [8, 9, false]);
  assert.equal(segmentInsights(heart.bands[0].efforts)!.sessions.length, 2);
  const more = heartRateBands([...efforts, ...session(4, [100], 159)]);
  assert.deepEqual(
    more.bands.map((b) => b.low),
    [140, 150],
  );
  assert.equal(more.short, true);
});
