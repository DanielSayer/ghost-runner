import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import type { Run } from "../src/engine/recording";
import {
  courseTrends,
  finishTrends,
  measureAttempt,
  trendHighlights,
} from "../src/library/trends";

function run(day: number, first = 300, second = 300, hr?: number) {
  return track(
    "synthetic",
    Array.from({ length: 401 }, (_, i) => ({
      lat: 0,
      lon: (5 * i) / 111195,
      hr,
      t:
        1700000000 +
        day * 86400 +
        (i <= 200 ? (first * i) / 200 : first + (second * (i - 200)) / 200),
    })),
  );
}
function trends(runs: Run[]) {
  const periods = finishTrends(runs)!;
  return courseTrends(
    periods,
    runs.map((r) => measureAttempt(periods.earlier[0], r)),
  );
}
const six = (make: (i: number) => Run) =>
  Array.from({ length: 6 }, (_, i) => make(i));

function highlights(runs: Run[]) {
  return trendHighlights(finishTrends(runs)!, trends(runs));
}

test("a flat finish can highlight lower heart rate or faster matched pace", () => {
  const runs = six((i) => run(i, 300, 300, i < 3 ? 160 : 157));
  assert.deepEqual(highlights(runs), {
    lead: "effort",
    effort: "hrAtPace",
    rows: ["finish", "pacing", "consistency"],
  });
  // Different subsets can support pace and finish comparisons.
  const periods = finishTrends(runs)!;
  const data = trends(runs);
  const paced = trendHighlights(periods, {
    ...data,
    hrAtPace: undefined,
    paceAtHr: { ...data.paceAtHr!, now: 297, delta: -3 },
  });
  assert.equal(paced.lead, "effort");
  assert.equal(paced.effort, "paceAtHr");
});

test("a faster or slower finish leads even if heart rate is lower", () => {
  for (const change of [-5, 5]) {
    const result = highlights(
      six((i) =>
        i < 3 ? run(i, 300, 300, 160) : run(i, 300, 300 + change, 157),
      ),
    );
    assert.equal(result.lead, "finish");
    assert.deepEqual(result.rows, ["effort", "pacing", "consistency"]);
  }
});

test("pacing shifts and one bpm do not displace a steady finish", () => {
  const runs = six((i) =>
    i < 3 ? run(i, 300, 300, 160) : run(i, 310, 290, 159),
  );
  assert.equal(highlights(runs).lead, "finish");
  const noTrace = highlights(six((i) => run(i)));
  assert.deepEqual(noTrace.rows, ["pacing", "consistency"]);
  assert.deepEqual(trendHighlights(finishTrends(runs.slice(0, 2))!).rows, []);
});

test("more consistent finishes can lead without any heart-rate data", () => {
  const result = highlights(
    [-10, 0, 10, 0, 0, 0].map((d, i) => run(i, 300, 300 + d)),
  );
  assert.equal(result.lead, "consistency");
  assert.deepEqual(result.rows, ["finish", "pacing"]);
});

test("small histories distinguish individual finishes from consistency", () => {
  assert.equal(finishTrends([run(0)]), undefined);
  const pair = finishTrends([run(2, 300.1), run(1, 300.4)])!;
  assert.equal(pair.finish.delta, 0);
  assert.equal(pair.spread, undefined);
  assert.equal(pair.recent[0].start, run(2).start);
});
test("five most recent against all earlier runs, resistant to an extreme finish", () => {
  const runs = [-20, -10, -10, 0, 10, 10, 20, 0, 0, 0, 1, 900].map((d, i) =>
    run(i, 300, 300 + d),
  );
  const result = finishTrends([...runs].reverse())!;
  assert.deepEqual(result.finish, {
    earlier: 7,
    recent: 5,
    before: 600,
    now: 600,
    delta: 0,
  });
  assert.equal(result.spread!.delta, -10);
  assert.deepEqual(result, finishTrends(runs));
});
test("flat finishes expose opposing aligned changes in halves and sections", () => {
  const runs = six((i) => (i < 3 ? run(i) : run(i, 310, 290)));
  const result = trends(runs.reverse());
  assert.equal(result.halves?.first.delta, 10);
  assert.equal(result.halves?.second.delta, -10);
  assert.equal(result.halves?.balance.delta, -20);
  assert.deepEqual(
    result.sections.map((s) => [s.delta, s.consistent, s.repeats]),
    [
      [10, true, 3],
      [-10, true, 3],
    ],
  );
  assert.equal(result.paceAtHr, undefined);
  assert.equal(result.hrAtPace, undefined);
});
test("second-half change uses each run's own first half", () => {
  const runs = [
    run(0),
    run(1),
    run(2),
    run(3, 290, 320),
    run(4, 300, 310),
    run(5, 310, 300),
  ];
  const { halves } = trends(runs);
  assert.equal(halves?.balance.now, 10);
  const mixed = trends([
    ...runs.slice(0, 3),
    run(3, 290, 310),
    run(4, 300, 320),
    run(5, 310, 300),
  ]);
  assert.equal(mixed.halves?.second.now, 310);
  assert.equal(mixed.halves?.first.now, 300);
  assert.equal(mixed.halves?.balance.now, 20);
});
test("halfway follows the aligned route despite uneven GPS distance drift", () => {
  const ref = run(0),
    drift = run(1);
  for (const point of drift.points) point.d += Math.min(point.d, 1000) * 0.04;
  drift.distance = drift.points.at(-1)!.d;
  const result = measureAttempt(ref, drift);
  assert.equal(Math.round(result.halves!.first), 300);
  assert.equal(Math.round(result.halves!.second), 300);
});
test("ties, small shifts and an isolated slow run do not establish section trends", () => {
  const result = trends(
    six((i) => run(i, i === 4 ? 450 : 300, i >= 3 ? 299 : 300)),
  );
  assert.deepEqual(
    result.sections.map((s) => s.consistent),
    [false, false],
  );
  assert.equal(result.sections[0].repeats, 0);
});
test("heart rate and pace are matched independently, using watch averages with good coverage", () => {
  const runs = six((i) => run(i, 300, 300, 160));
  for (const r of runs.slice(3)) r.session = { avgHr: 152 };
  const result = trends(runs);
  assert.equal(result.hrAtPace?.delta, -8);
  assert.equal(result.paceAtHr, undefined);
  const faster = trends(
    six((i) => (i < 3 ? run(i, 300, 300, 160) : run(i, 285, 285, 159))),
  );
  assert.equal(faster.paceAtHr?.delta, -15);
  assert.equal(faster.hrAtPace, undefined);
});
test("shared bands include boundaries, avoid double counting and report only matched runs", () => {
  const runs = [140, 155, 157, 155, 190, 160, 159, 156, 155, 130].map((hr, i) =>
    run(i, 300, 300, hr),
  );
  const result = trends(runs);
  assert.deepEqual(result.paceAtHr, {
    low: 155,
    high: 159,
    earlier: 3,
    recent: 3,
    before: 300,
    now: 300,
    delta: 0,
  });
  assert.equal(result.hrAtPace?.recent, 5);
});
test("short traces, invalid readings, gaps and session averages alone cannot make a match", () => {
  const runs = six((i) => run(i, 300, 300, 155));
  runs[0].session = { avgHr: 155 };
  for (const p of runs[0].points) delete p.hr;
  for (const p of runs[1].points) if (p.t > 470) p.hr = 255;
  runs[5].points = runs[5].points.filter((p) => p.t < 350 || p.t > 370);
  const result = trends(runs);
  assert.deepEqual(result.coverage, { earlier: 1, recent: 2 });
  assert.equal(result.hrAtPace, undefined);
  assert.equal(result.halves, undefined);
  assert.equal(result.sections.length, 1);
  assert.equal(result.sections[0].from, 0);
});
test("elapsed time, not sample count, determines heart rate and coverage", () => {
  const r = run(0, 300, 300, 150);
  r.points = r.points.filter((p, i) => p.t <= 300 || i % 5 === 0);
  for (const p of r.points) if (p.t > 300) p.hr = 170;
  assert.equal(measureAttempt(r, r).effort?.hr, 160);
  for (const p of r.points) if (p.t > 300) delete p.hr;
  assert.equal(measureAttempt(r, r).effort, undefined);
});
