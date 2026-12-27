import test from "node:test";
import assert from "node:assert/strict";
import { annual, day, history, records } from "../src/stats/calendar";
import type { Run } from "../src/engine/recording";
function run(date: string, distance = 5000, duration = 1500) {
  return {
    start: new Date(date + "T23:00:00").getTime() / 1000,
    distance,
    duration,
    points: [
      { d: 0, t: 0 },
      { d: distance, t: duration },
    ],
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
