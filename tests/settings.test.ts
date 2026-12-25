import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/race";
import { identity } from "../src/engine/recording";
import { reconcile } from "../src/library/history";
import { defaultPlan } from "../src/target/plan";
import {
  combine,
  fromStorage,
  parseBackup,
  values,
} from "../src/settings/backup";
import { banks, keys } from "../src/settings/banks";
import { summarise } from "../src/summary/summary";
import {
  defaults,
  units,
  streets,
  mile,
  savedPreferences,
  mapAvailable,
} from "../src/settings/preferences";
import { exportRun } from "../src/settings/export";
const run = track(
  "Private",
  Array.from({ length: 31 }, (_, i) => ({
    t: 10000 + i * 30,
    lat: 0,
    lon: i / 1000,
    hr: 123,
  })),
);
const courses = reconcile([run], []).records;
courses[0].name = "Home";
courses[0].favourite = true;
const sample = {
  format: "ghost-runner/1",
  runs: [run],
  courses,
  segments: [{ name: "Hill", from: 0, to: 200, sourceId: identity(run) }],
  plans: { [courses[0].id]: defaultPlan([run]) },
  settings: { ...defaults, distance: "mi" as const },
};
const backup = parseBackup(JSON.stringify(sample));
test("portable library preserves records, plans and settings and refuses ambiguous merges", () => {
  assert.deepEqual(fromStorage(values(backup)), backup);
  assert.deepEqual(combine(backup, backup, true), backup);
  assert.deepEqual(
    combine(fromStorage(keys.map(() => null)), backup, false).settings,
    defaults,
  );
  assert.equal(
    combine(
      backup,
      { ...backup, courses: [{ ...courses[0], name: "New" }] },
      true,
    ).courses[0].name,
    "Home",
  );
  for (const change of [
    { format: 2 },
    { runs: [run, run] },
    { settings: {} },
    { segments: [{ ...sample.segments[0], to: 1e9 }] },
    { runs: [{ ...run, target: {} }] },
    { courses: [] },
    { plans: { bad: {} } },
    { token: "private" },
  ])
    assert.throws(() => parseBackup(JSON.stringify({ ...sample, ...change })));
});
test("activation failures and stale previews leave active data intact", async () => {
  const map = new Map([
    ["ghost-runs-v1", "[]"],
    ["credentials", "secret"],
  ]);
  let fail = "";
  const store = banks({
    async getItem(k) {
      return map.get(k) ?? null;
    },
    async setItem(k, v) {
      if (k === fail) throw Error("Full");
      map.set(k, v);
    },
    async removeItem(k) {
      map.delete(k);
    },
  });
  const { version } = await store.snapshot();
  for (fail of ["b:ghost-segments-v1", "ghost-bank-v1"]) {
    await assert.rejects(store.install(version, values(backup)));
    assert.equal(await store.getItem(keys[0]), "[]");
    assert.equal(map.has("b:ghost-runs-v1"), false);
  }
  fail = "";
  await store.setItem(keys[1], "[]");
  await assert.rejects(store.install(version, values(backup)));
  await store.install((await store.snapshot()).version, values(backup));
  await assert.rejects(store.setItem(keys[0], "stale"));
  store.resume();
  const result = await store.snapshot();
  assert.deepEqual(fromStorage(result.values), backup);
  assert.ok(!JSON.stringify(result.values).includes("secret"));
});
test("summary stays location free, GPX hides revisits and short routes fail closed", () => {
  const prefs = { ...defaults, share: "Route" as const };
  const body = exportRun(
    {
      ...run,
      points: [
        ...run.points.slice(0, 8),
        run.points[0],
        ...run.points.slice(8),
      ],
    },
    prefs,
  ).body;
  assert.equal(body.match(/<trkseg>/g)?.length, 2);
  assert.doesNotMatch(body, /lon="(0|0.001|0.029|0.03)"|Private|time|hr=/);
  assert.match(exportRun(run, { ...prefs, hide: "Off" }).body, /lon="0"/);
  assert.throws(() =>
    exportRun({ ...run, points: run.points.slice(0, 3) }, prefs),
  );
  assert.doesNotMatch(exportRun(run, defaults).body, /Private|lat|lon/);
  assert.equal(streets({ ...defaults, online: "Off" }), false);
  assert.equal(streets({ ...defaults, map: "Route" }), false);
  const u = units({ ...defaults, distance: "mi", pace: "mi", elevation: "ft" });
  assert.equal(u.distance(mile), "1.00 mi");
  assert.equal(u.height(0.3048), 1);
  assert.equal(u.pace(1000), mile);
});

test("historical courses, older backups and same-course imports preserve local decisions", () => {
  const old = {
    id: "course:old",
    name: "Old",
    members: [],
    fallback: "Former course",
  };
  const prior = parseBackup(
    JSON.stringify({ ...sample, courses: [...courses, old] }),
  );
  assert.deepEqual(
    combine(fromStorage(keys.map(() => null)), prior, true),
    prior,
  );
  const next = track(
    "Another",
    run.points.map((p) => ({ ...p, t: p.t + 30000 })),
  );
  const other = reconcile([next], []).records;
  const newer = parseBackup(
    JSON.stringify({
      ...sample,
      runs: [next],
      courses: other,
      segments: [],
      plans: {},
    }),
  );
  const both = combine(backup, newer, false);
  assert.equal(both.runs.length, 2);
  assert.equal(both.courses.length, 1);
  assert.equal(both.courses[0].name, "Home");
  assert.deepEqual(combine(both, backup, false), both);
  const conflicting = {
    ...sample,
    courses: [{ ...courses[0], members: [identity(run), identity(next)] }],
  };
  const split = { ...backup, courses: [...backup.courses, ...other] };
  assert.throws(
    () => combine(split, parseBackup(JSON.stringify(conflicting)), false),
    /Overlapping/,
  );
});
test("inconsistent point distances and invalid coordinates are refused", () => {
  for (const change of [{ lat: 91 }, { d: 15 }]) {
    const points = run.points.map((p, i) =>
      i === 1 ? { ...p, ...change } : p,
    );
    const changed = { ...run, points };
    assert.throws(() =>
      parseBackup(
        JSON.stringify({
          ...sample,
          runs: [changed],
          courses: reconcile([changed], []).records,
          segments: [],
          plans: {},
        }),
      ),
    );
  }
});
test("saved settings migrate conservatively and offline maps never mount", () => {
  const p = savedPreferences(
    '{"unknown":1,"distance":"mi","online":true,"hide":false,"share":"Full"}',
  );
  assert.deepEqual(p, { ...defaults, distance: "mi", online: "Off" });
  const ok = { isConnected: true, isInternetReachable: true };
  assert.equal(mapAvailable(defaults, ok, false), true);
  assert.equal(mapAvailable(p, ok, false), false);
  assert.equal(
    mapAvailable(defaults, { ...ok, isConnected: false }, false),
    false,
  );
  assert.equal(
    mapAvailable(defaults, { ...ok, isInternetReachable: false }, false),
    false,
  );
  assert.equal(mapAvailable(defaults, ok, true), false);
});
test("mile splits conserve elapsed time and leave stored distances intact", () => {
  const data = summarise(run, mile);
  assert.equal(data.splits[0].distance, mile);
  assert.equal(data.splits.length, 3);
  assert.equal(
    data.splits.reduce((n, s) => n + s.time, 0),
    run.duration,
  );
  assert.equal(summarise(run).splits.length, 4);
  assert.match(
    exportRun(run, { ...defaults, distance: "mi", pace: "mi" }).body,
    /mi .*\/mi$/,
  );
});

test("library saves switch runs and courses together and preserve queued edits", async () => {
  const data = new Map(keys.map((k) => [k, k]));
  let fail = "";
  const store = banks({
    async getItem(k) {
      return data.get(k) ?? null;
    },
    async setItem(k, v) {
      if (k === fail) throw Error("Full");
      data.set(k, v);
    },
    async removeItem(k) {
      data.delete(k);
    },
  });
  for (fail of ["b:ghost-runs-v1", "b:ghost-courses-v1", "ghost-bank-v1"]) {
    await assert.rejects(store.saveLibrary("runs", "courses"));
    assert.deepEqual((await store.snapshot()).values, keys);
  }
  fail = "";
  const before = await store.snapshot();
  const save = store.saveLibrary("runs", "courses");
  await Promise.all([save, store.setItem(keys[4], "new prefs")]);
  await assert.rejects(store.install(before.version, before.values));
  await store.saveLibrary("more runs", "more courses");
  assert.deepEqual((await store.snapshot()).values, [
    "more runs",
    "more courses",
    keys[2],
    keys[3],
    "new prefs",
    keys[5],
    keys[6],
  ]);
});
