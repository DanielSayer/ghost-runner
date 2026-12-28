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
