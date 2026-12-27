import { test } from "node:test";
import assert from "node:assert/strict";
import type { Run } from "../src/engine/recording";
import {
  familiarStretch,
  historyRows,
  filterRows,
  latestComparison,
  localDay,
  rowsForDay,
} from "../src/library/discovery";

function run(day: number, distance: number, sport?: string): Run {
  return {
    name: "Morning " + day,
    start: new Date(2026, 11, day, 0, 15).getTime() / 1000,
    duration: 300 + day,
    distance,
    points: [],
    session: { sport },
  };
}
test("run type is independent of sport and combines with note search and calendar", () => {
  const easy: Run = {
    ...run(2, 5000, "running"),
    log: { type: "Easy", notes: "River path" },
  };
  const rows = historyRows([
    { name: "Park", runs: [easy, run(1, 5000, "running")] },
  ]);
  const match = filterRows(rows, {
    query: "RIVER",
    distance: 2,
    type: "running",
    runType: "Easy",
  });
  assert.equal(rowsForDay(match, localDay(easy))[0].run, easy);
  assert.equal(filterRows(rows, { query: "easy", distance: 0 }).length, 1);
  assert.equal(
    filterRows(rows, { query: "river", distance: 0, runType: "Race" }).length,
    0,
  );
});

test("history interleaves courses and combines name, local date, sport and distance filters", () => {
  const a = run(1, 4999),
    b = run(2, 5000, "running"),
    c = run(3, 10000, "cycling");
  const rows = historyRows([
    { name: "Hill", runs: [c, a] },
    { name: "River", runs: [b] },
  ]);
  assert.deepEqual(
    rows.map((r) => r.run),
    [c, b, a],
  );
  assert.equal(localDay(b), new Date(2026, 11, 2).getTime());
  assert.deepEqual(
    filterRows(rows, {
      query: " RIV ",
      distance: 2,
      type: "running",
    }).map((r) => r.run),
    [b],
  );
  assert.deepEqual(
    filterRows(rows, {
      query: "Morning",
      distance: 1,
      type: "Unspecified",
    }).map((r) => r.run),
    [a],
  );
  assert.deepEqual(
    filterRows(rows, { query: "", distance: 3 }).map((r) => r.run),
    [c],
  );
  assert.deepEqual(
    filterRows(rows, { query: "Hill", distance: 2, type: "running" }),
    [],
  );
  assert.deepEqual(
    filterRows(rows, { query: "River", distance: 2, type: "cycling" }),
    [],
  );
  assert.deepEqual(rowsForDay(rows, localDay(b)), [rows[1]]);
  assert.deepEqual(rowsForDay(rows), rows);
});
test("Home keeps legacy attempts and skips conflicting sports, suspect timing and simultaneous starts", () => {
  const latest = run(6, 5000, "running"),
    legacy = run(3, 5000),
    pb = run(2, 5000, "running");
  const result = latestComparison([
    latest,
    { ...latest, duration: 100 },
    run(5, 5000, "cycling"),
    { ...run(4, 5000), warning: "gap" },
    legacy,
    pb,
    { ...run(1, 5000), duration: 302.1 },
  ]);
  assert.equal(result.previous, legacy);
  assert.equal(result.best, pb);
  assert.equal(latestComparison([latest]).best, undefined);
  assert.equal(
    latestComparison([{ ...latest, warning: "gap" }, legacy]).previous,
    undefined,
  );
  assert.equal(
    latestComparison([latest, run(2, 5000, "walking")]).previous,
    undefined,
  );
});

test("segment discovery ranks a measured best over repeats and ignores uncertain crossings", () => {
  const latest = run(3, 5000),
    prior = run(2, 5000);
  const crossing = (source: Run, end: number, uncertain = false) => ({
    source,
    from: 0,
    to: 200,
    start: 0,
    end,
    uncertain,
  });
  const route = {
    source: latest,
    sourceId: "sample",
    from: 0,
    to: 200,
    name: "Park",
  };
  const familiar = {
    route,
    efforts: [
      crossing(latest, 70),
      crossing(prior, 59),
      crossing(latest, 40, true),
    ],
  };
  assert.equal(familiarStretch(latest, [familiar])?.seconds, 70);
  const record = {
    route: { ...route, name: "Path" },
    efforts: [crossing(latest, 60), crossing(prior, 63)],
  };
  assert.equal(familiarStretch(latest, [familiar, record])?.route.name, "Path");
  assert.equal(
    familiarStretch(latest, [
      { route, efforts: [crossing(latest, 45, true), crossing(prior, 70)] },
    ]),
    undefined,
  );
});
