import { test } from "node:test";
import assert from "node:assert/strict";
import { identity, indoorRun, track } from "../src/engine/recording";
import { batch, editRun } from "../src/library/catalog";
import { decodeRuns } from "../src/library/decodeRuns";
import { reconcile } from "../src/library/history";
import {
  combine,
  fromStorage,
  parseBackup,
  values,
} from "../src/settings/backup";
import { defaults } from "../src/settings/preferences";
import { compare } from "../src/engine/alignment";
import { suggestions } from "../src/library/catalog";
import { theoreticalBest } from "../src/library/theoretical";
import { bookmark, restore } from "../src/library/replayBookmark";
import { findEfforts } from "../src/engine/segmentMatch";
import { usable } from "../src/segments/editorSpan";
import { scan, resolveSaved } from "../src/segments/discover";
import { indexRuns } from "../src/explore/atlas";
import { exportRun } from "../src/settings/export";
import { achievements } from "../src/achievements/achievements";
import { annual, day, history, records } from "../src/stats/calendar";
import { distanceTrends, performanceData } from "../src/stats/trends";
import { bestEffort } from "../src/engine/bestEffort";
import {
  historyRows,
  filterRows,
  rowsForDay,
  localDay,
} from "../src/library/discovery";
import { importedRuns } from "../src/imports/results";
import { summarise } from "../src/summary/summary";
import { sensorTrace } from "../src/summary/sensorTrace";

const start = 1700000000;
const totals = { start, elapsed: 1500, distance: 5000 };
const indoor = indoorRun("gym", "treadmill", totals, [{ t: start, hr: 145 }]);
const gps = track("park", [
  { lat: 0, lon: 0, t: start },
  { lat: 0, lon: 0.001, t: start + 30 },
]);

function backup(runs = [indoor]) {
  return parseBackup(
    JSON.stringify({
      format: "ghost-runner/1",
      runs,
      courses: reconcile(runs, []).records,
      segments: [],
      plans: {},
      settings: defaults,
    }),
  );
}

test("indoor recordings survive restart and backup without course membership", () => {
  const saved = backup();
  assert.deepEqual(saved.courses, []);
  assert.deepEqual(fromStorage(values(saved)), saved);
  const mixed = combine(backup([gps]), saved);
  assert.deepEqual(mixed.courses, backup([gps]).courses);
  assert.deepEqual(combine(mixed, saved), mixed);
  assert.deepEqual(decodeRuns(JSON.stringify(mixed.runs)), mixed.runs);
  for (const change of [
    { points: gps.points },
    { distance: 1 },
    { indoor: undefined },
    { indoor: { ...indoor.indoor!, samples: [{ t: -1 }] } },
  ])
    assert.throws(() => backup([{ ...indoor, ...change }]));
  assert.throws(() =>
    parseBackup(
      JSON.stringify({
        ...saved,
        courses: [{ ...mixed.courses[0], members: [identity(indoor)] }],
      }),
    ),
  );
});

test("exact indoor totals deduplicate across edits, refreshing sensors by time", () => {
  const renamed = editRun([indoor], {
    action: "rename",
    run: indoor,
    name: "Morning",
  })[0];
  const logged = editRun([renamed], {
    action: "log",
    run: renamed,
    log: { notes: "Steady" },
  })[0];
  const copy = indoorRun("copy", "indoorRunning", totals, [
    { t: start, power: 201 },
    { t: start + 1, spm: 162 },
  ]);
  const { runs, outcomes } = batch(
    [logged, gps],
    [
      { name: "copy", run: copy },
      { name: "again", run: indoor },
    ],
  );
  assert.deepEqual(
    outcomes.map((o) => o.status),
    ["Refreshed", "Already saved"],
  );
  assert.equal(identity(runs[0]), identity(indoor));
  assert.notEqual(
    identity(indoor),
    identity(
      indoorRun("other", "treadmill", { ...totals, distance: 5000.01 }, []),
    ),
  );
  assert.equal(runs[0].name, "Morning");
  assert.equal(runs[0].log?.notes, "Steady");
  assert.deepEqual(runs[0].indoor?.samples, [
    { t: 0, hr: 145, power: 201 },
    { t: 1, spm: 162 },
  ]);
  assert.deepEqual(editRun(runs, { action: "delete", run: runs[0] }), [gps]);
});

function finish<T>(work: Generator<void, T>) {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

test("indoor sessions never enter routes, segments, replays or GPX", () => {
  assert.equal(compare(indoor, gps).matches, false);
  assert.deepEqual(suggestions(gps, [gps, indoor]).options, []);
  assert.equal(theoreticalBest([indoor, gps]).ghost, undefined);
  assert.equal(restore([gps, indoor], bookmark([gps, indoor], 5)), undefined);
  assert.equal(usable(indoor), false);
  const span = { from: 0, to: 100 };
  assert.deepEqual(findEfforts(indoor, span, gps), []);
  assert.deepEqual(findEfforts(gps, span, indoor), []);
  assert.deepEqual(finish(scan([indoor])), []);
  assert.deepEqual(
    finish(
      resolveSaved(
        [gps, indoor],
        [{ ...span, name: "missing", sourceId: identity(indoor) }],
      ),
    ),
    [],
  );
  assert.deepEqual([...finish(indexRuns([indoor, gps])).tracks.keys()], [gps]);
  assert.throws(
    () => exportRun(indoor, { ...defaults, share: "Route" }),
    /GPS/,
  );
  assert.equal(
    exportRun(indoor, { ...defaults, share: "Summary" }).extension,
    "txt",
  );
});

test("watch distance counts for volume, consistency and distance medals only", () => {
  const runs = [0, 1, 2].map((i) =>
    indoorRun("day", "treadmill", { ...totals, start: start + i * 86400 }, []),
  );
  const rows = history(runs);
  const data = annual(rows, 2023, day(2023, 11, 31));
  assert.equal(data.summary.days, 3);
  assert.equal(data.summary.distance, 15000);
  assert.equal(data.summary.time, 4500);
  assert.equal(records(rows)[0].best, 15000);
  assert.ok(performanceData(data, 1000).negative.every((v) => v === undefined));
  assert.equal(finish(bestEffort(indoor, 1000)), undefined);
  assert.ok(
    finish(distanceTrends(data, rows)).every((d) => d.best === undefined),
  );
  const collection = finish(achievements([], undefined, {}, [], runs));
  assert.equal(collection.km, 15);
  assert.equal(collection.runs, 3);
  const earned = collection.medals.filter((m) => m.run).map((m) => m.title);
  assert.ok(earned.includes("A Hat-Trick"));
  assert.ok(earned.includes("Finding Your Feet"));
  assert.ok(!earned.includes("Breaking Thirty"));
  assert.ok(!earned.includes("Full Circle"));
  const later = { ...gps, start: start + 4 * 86400 };
  const mixed = finish(
    achievements(
      [{ id: "route", runs: [later] }],
      undefined,
      {},
      [],
      [...runs, later],
    ),
  );
  assert.equal(mixed.runs, 4);
  assert.ok(!mixed.medals.find((m) => m.title === "Far From Home")?.run);
});

test("the calendar, search and receipts include runs without courses", () => {
  const logged = { ...indoor, log: { notes: "hotel gym" } };
  const { runs, outcomes } = batch(
    [],
    [
      { name: "day", run: logged },
      { name: "park", run: gps },
    ],
  );
  const { groups } = reconcile(runs, []);
  const rows = historyRows(groups, runs);
  assert.equal(rowsForDay(rows, localDay(indoor)).length, 2);
  for (const query of ["treadmill", "indoor", "Hotel"]) {
    assert.deepEqual(
      filterRows(rows, { query, distance: 0 }).map((r) => r.run),
      [logged],
    );
  }
  const pages = importedRuns(groups, outcomes, runs);
  assert.equal(pages.length, 2);
  assert.equal(pages.find((p) => p.run === logged)?.course, undefined);
});

test("indoor summary uses timed sensors and does not invent kilometre splits", () => {
  const run = indoorRun("gym", "treadmill", totals, [
    { t: start, hr: 120, spm: 154, power: 200 },
    { t: start + 10, hr: 160, spm: 165, power: 255 },
  ]);
  assert.deepEqual(summarise(run), {
    avgHr: 140,
    maxHr: 160,
    pace: 300,
    splits: [],
  });
  for (const key of ["hr", "spm", "power"] as const)
    assert.ok(sensorTrace(run, key));
  assert.equal(sensorTrace(run, "altitude"), undefined);
});
