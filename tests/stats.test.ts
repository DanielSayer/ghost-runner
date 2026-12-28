import { dateRangeInsets } from "../src/stats/dateRangeInsets";
import test from "node:test";
import assert from "node:assert/strict";
import {
  annual,
  day,
  history,
  records,
  type Annual,
  type History,
} from "../src/stats/calendar";
import { matched, performanceData, distanceTrends } from "../src/stats/trends";
import type { Run } from "../src/engine/recording";
function run(date: string, distance = 5000, duration = 1500) {
  return {
    start: new Date(date + "T23:00:00").getTime() / 1000,
    distance,
    duration,
    points: Array.from({ length: distance / 10 + 1 }, (_, i) => ({
      d: i * 10,
      t: (duration * i * 10) / distance,
    })),
  } as Run;
}
test("calendar totals count double days once, omit targets and preserve missing ascent", () => {
  const r = run("2024-02-29");
  const data = annual(
    history([
      r,
      { ...r, target: { distance: 1, seconds: [] } },
      { ...r, session: { ascent: 0 } },
      run("2023-02-28"),
      run("2023-03-01"),
    ]),
    2024,
    day(2024, 1, 29),
  );
  assert.deepEqual(data.summary, {
    days: 1,
    runs: 2,
    time: 3000,
    distance: 10000,
    gain: 0,
    coverage: 1,
  });
  assert.deepEqual(data.cumulative.at(-1), { a: 10000, b: 5000 });
  assert.equal(data.weekly.at(-1)?.from, day(2024, 1, 26));
  assert.equal(data.monthly[0].distance, 0);
});
test("rolling weeks cross years and exclude day eight", () => {
  const rows = history(
    ["2025-01-07", "2024-12-31", "2025-01-06"].map((d) => run(d)),
  );
  assert.equal(records(rows)[0].best, 10000);
  assert.equal(records(rows)[1].best, 15000);
  assert.equal(
    annual(rows, 2025, day(2025, 0, 7)).weekly.at(-2)?.distance,
    5000,
  );
});
function trends(data: Annual, rows: History) {
  const work = distanceTrends(data, rows);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

test("monthly best efforts preserve previous PBs and empty months", () => {
  const rows = history([
    run("2024-12-01", 5000, 1200),
    run("2025-02-01", 10000, 3000),
    run("2025-02-02", 5000, 1550),
  ]);
  const data = annual(rows, 2025, day(2025, 2, 5));
  const result = {
    ...performanceData(data, 1000),
    ...trends(data, rows)[1],
  };
  assert.deepEqual(result.fastest, [undefined, 1500, undefined]);
  assert.deepEqual(result.progression, [1200, 1200, 1200]);
  assert.deepEqual(result.paces, [undefined, 305, undefined]);
  assert.equal(
    result.bins.reduce((a, b) => a + b),
    2,
  );
});

test("tiles and lifetime PBs use the fastest continuous stretch across date changes", () => {
  const middle = run("2025-02-01", 10000, 3000);
  for (const p of middle.points) {
    p.t = 0.4 * p.d - 0.2 * Math.min(5000, Math.max(0, p.d - 2500));
  }
  const gap = run("2025-03-01", 5000, 900);
  gap.points.splice(200, 100);
  const rows = history([
    run("2024-01-02", 5000, 1100),
    middle,
    gap,
    run("2026-01-01", 5000, 1200),
  ]);
  const year = trends(annual(rows, 2025, day(2025, 2, 31)), rows);
  // March still has a clean kilometre on either side of the gap.
  assert.deepEqual(
    year.map((t) => t.best),
    [180, 1000, 3000, undefined],
  );
  assert.deepEqual(year[1].fastest, [undefined, 1000, undefined]);
  assert.deepEqual(year[1].progression, [1100, 1000, 1000]);
  const next = trends(annual(rows, 2026, day(2026)), rows);
  assert.equal(next[1].best, 1200);
  assert.deepEqual(next[1].progression, [1000]);
});
test("matched courses require two visits in each half and weight courses equally", () => {
  const attempts = (time: number) =>
    ["01-01", "02-01", "10-01", "11-01"].map((d, i) =>
      run("2025-" + d, 5000, i < 2 ? 1500 : time),
    );
  const groups = [
    { runs: attempts(1350) },
    { runs: attempts(1500) },
    { runs: attempts(600).slice(1) },
  ];
  const data = annual(
    history(groups.flatMap((g) => g.runs)),
    2025,
    day(2025, 11, 31),
  );
  const result = matched(data, groups);
  assert.equal(result.courses, 2);
  assert.equal(result.attempts, 8);
  assert.equal(result.change?.toFixed(1), "5.0");
});

import { averages, weekRange, total } from "../src/stats/calendar";
test("scoreboard averages wait for four active periods and preserve unknown climb", () => {
  const active = total(history([run("2026-01-01")]));
  const periods = [active, active, active, total([]), active, active];
  assert.deepEqual(averages(periods, [1, 2, 3, 0, 5, 6]), [
    undefined,
    undefined,
    undefined,
    undefined,
    2.5,
    3.5,
  ]);
  assert.equal(averages(periods, [1, 2, 3, 0, undefined, 6]).at(-1), undefined);
  assert.equal(weekRange(day(2026, 10, 30), day(2026, 11, 2)), "30 Nov–2 Dec");
  assert.equal(weekRange(day(2026, 11, 21), day(2026, 11, 27)), "21–27 Dec");
});
test("distance tiles only show qualifying efforts within the chosen year", () => {
  const rows = history([
    run("2025-01-01", 10000, 2400),
    run("2026-02-01", 5000, 1550),
  ]);
  const data = annual(rows, 2026, day(2026, 11, 27));
  const result = trends(data, rows);
  assert.equal(result[1].best, 1550);
  assert.equal(result[2].best, undefined);
});

test("interpolated half seconds round up consistently for distance records", () => {
  const even = run("2025-01-01", 10000, 3001);
  for (const [i, p] of even.points.entries()) p.t = (i / 1000) * 3001;
  const rows = history([even]);
  const result = trends(annual(rows, 2025, day(2025)), rows);
  assert.equal(result[1].best, 1501);
});

import { lifetime } from "../src/stats/calendar";
test("all time spans gaps and keeps the same month in different years distinct", () => {
  const rows = history([
    run("2026-12-01", 5000, 1400),
    run("2024-12-01", 5000, 1500),
    run("2025-01-02", 10000, 3300),
    run("2027-01-01"),
  ]);
  const data = lifetime(rows, day(2026, 11, 27));
  assert.deepEqual(
    data.yearly.map((t) => t.distance),
    [5000, 10000, 5000],
  );
  assert.equal(data.summary.days, 3);
  assert.equal(data.cumulative.at(-1)?.a, 20000);
  assert.equal(data.monthLabels[0], "Dec 2024");
  assert.equal(data.monthLabels[24], "Dec 2026");
  assert.equal(performanceData(data, 1000).paces[0], 300);
  assert.equal(trends(data, rows)[1].best, 1400);
  assert.equal(
    lifetime(
      rows.filter((r) => r.run.distance === 5000),
      day(2026, 11, 27),
    ).yearly[1].runs,
    0,
  );
});

test("date range choices clear the gesture bar and screen edges", () => {
  for (const bottom of [0, 24, 48]) {
    const padding = dateRangeInsets({ left: 0, right: 0, bottom });
    assert.equal(padding.paddingBottom - bottom, 16);
    assert.equal(padding.paddingLeft, 20);
    assert.equal(padding.paddingRight, 20);
  }
  const landscape = dateRangeInsets({ left: 44, right: 32, bottom: 0 });
  assert.ok(landscape.paddingLeft >= 44 && landscape.paddingRight >= 32);
});
