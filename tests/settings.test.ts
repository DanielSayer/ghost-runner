import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import { identity } from "../src/engine/recording";
import { reconcile } from "../src/library/history";
import { defaultPlan } from "../src/target/plan";
import {
  combine,
  fromStorage,
  parseBackup,
  values,
} from "../src/settings/backup";
import { banks, keys, type BankValues } from "../src/storage/banks";
import { backupWorkflow } from "../src/settings/backupWorkflow";
import { decodeRuns } from "../src/library/decodeRuns";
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
const emptyBank = Object.fromEntries(
  Object.values(keys).map((key) => [key, null]),
) as BankValues;
const backup = parseBackup(JSON.stringify(sample));
test("run logs round-trip in backups but stay out of shares and cannot overwrite local edits", () => {
  const log = {
    type: "Race",
    exertion: 10,
    notes: "Private reflection",
  } as const;
  const logged = { ...run, log };
  const restore = (value: unknown) =>
    parseBackup(JSON.stringify({ ...sample, runs: [{ ...run, log: value }] }));
  const saved = restore(log);
  assert.deepEqual(fromStorage(values(saved)).runs[0].log, log);
  assert.deepEqual(combine(saved, restore({ exertion: 1 })).runs[0].log, log);
  for (const share of ["Summary", "Route"] as const)
    assert.deepEqual(
      exportRun(logged, { ...defaults, share }),
      exportRun(run, { ...defaults, share }),
    );
  for (const bad of [
    null,
    [],
    { type: "Invalid" },
    { exertion: 0 },
    { exertion: 1.5 },
    { notes: 42 },
    { notes: "a".repeat(2001) },
    { extra: "data" },
  ])
    assert.throws(() => restore(bad));
});
test("portable library preserves records, plans and settings and refuses ambiguous merges", () => {
  assert.deepEqual(fromStorage(values(backup)), backup);
  assert.deepEqual(combine(backup, backup), backup);
  assert.deepEqual(combine(fromStorage(emptyBank), backup).settings, defaults);
  assert.equal(
    combine(backup, { ...backup, courses: [{ ...courses[0], name: "New" }] })
      .courses[0].name,
    "Home",
  );
  for (const change of [
    { format: 2 },
    { runs: [run, run] },
    { settings: {} },
    { segments: [{ ...sample.segments[0], to: 1e9 }] },
    { runs: [{ ...run, target: {} }] },
    { courses: [] },
    { plans: { bad: defaultPlan([run]) } },
    { plans: { [courses[0].id]: {} } },
    { token: "private" },
  ])
    assert.throws(() => parseBackup(JSON.stringify({ ...sample, ...change })));
});
function testStore(
  data = new Map<string, string>(),
  write = (key: string, value: string) => {
    data.set(key, value);
  },
) {
  return banks({
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      write(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  });
}

test("activation failures and stale previews leave active data intact", async () => {
  const map = new Map([
    ["ghost-runs-v1", "[]"],
    ["credentials", "secret"],
  ]);
  let fail = "";
  const store = testStore(map, (key, value) => {
    if (key === fail) throw Error("Full");
    map.set(key, value);
  });
  const { version } = await store.snapshot();
  for (fail of ["b:ghost-segments-v1", "ghost-bank-v1"]) {
    await assert.rejects(store.install(version, values(backup)));
    assert.equal(await store.getItem(keys.runs), "[]");
    assert.equal(map.has("b:ghost-runs-v1"), false);
  }
  fail = "";
  await store.setItem(keys.courses, "[]");
  await assert.rejects(store.install(version, values(backup)));
  await store.install((await store.snapshot()).version, values(backup));
  await assert.rejects(store.setItem(keys.runs, "stale"));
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
  assert.doesNotMatch(body, /lon="(0|0.001|0.029|0.03)"|Private|time|\bhr\b/i);
  assert.match(exportRun(run, { ...prefs, hide: "Off" }).body, /lon="0"/);
  assert.throws(() =>
    exportRun({ ...run, points: run.points.slice(0, 3) }, prefs),
  );
  assert.doesNotMatch(exportRun(run, defaults).body, /Private|lat|lon/);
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
  assert.deepEqual(combine(fromStorage(emptyBank), prior), {
    ...prior,
    settings: defaults,
  });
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
  const both = combine(backup, newer);
  assert.equal(both.runs.length, 2);
  assert.equal(both.courses.length, 1);
  assert.equal(both.courses[0].name, "Home");
  assert.deepEqual(combine(both, backup), both);
  const conflicting = {
    ...sample,
    courses: [{ ...courses[0], members: [identity(run), identity(next)] }],
  };
  const split = { ...backup, courses: [...backup.courses, ...other] };
  assert.throws(
    () => combine(split, parseBackup(JSON.stringify(conflicting))),
    /Overlapping/,
  );
});
test("inconsistent point distances and invalid coordinates are refused", () => {
  for (const points of [
    run.points.map((p) => ({ ...p, lon: p.lon + 181 })),
    run.points.map((p, i) => (i === 1 ? { ...p, d: 15 } : p)),
  ]) {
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
test("retired colour modes keep the visible theme across settings and backups", () => {
  for (const [theme, mode, expected] of [
    ["Echo", "Theme", "Echo"],
    ["Echo", "Light", "Daybreak"],
    ["Daybreak", "Dark", "Pacer"],
    ["Contour", "Dark", "Contour"],
  ]) {
    const settings = { ...sample.settings, theme, mode };
    const migrated = { ...sample.settings, theme: expected };
    assert.deepEqual(savedPreferences(JSON.stringify(settings)), migrated);
    assert.deepEqual(
      parseBackup(JSON.stringify({ ...sample, settings })).settings,
      migrated,
    );
  }
  for (const invalid of [
    { mode: "invalid" },
    { mode: "Light", theme: "unknown" },
  ]) {
    const settings = { ...sample.settings, ...invalid };
    assert.throws(() => parseBackup(JSON.stringify({ ...sample, settings })));
  }
});
test("street styles round-trip without bypassing online privacy choices", () => {
  for (const map of ["Streets", "Dark", "Colour", "Light", "Route"] as const) {
    const settings = { ...defaults, map };
    assert.deepEqual(
      parseBackup(JSON.stringify({ ...sample, settings })).settings,
      settings,
    );
    assert.equal(
      streets(savedPreferences(JSON.stringify(settings))),
      map !== "Route",
    );
    assert.equal(streets({ ...settings, online: "Off" }), false);
  }
  const settings = { ...defaults, map: "https://other.example/" };
  assert.throws(() => parseBackup(JSON.stringify({ ...sample, settings })));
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
  const data = new Map(
    Object.values(keys).map((k) => [k, k] as [string, string]),
  );
  let fail = "";
  const store = testStore(data, (key, value) => {
    if (key === fail) throw Error("Full");
    data.set(key, value);
  });
  for (fail of ["b:ghost-runs-v1", "b:ghost-courses-v1", "ghost-bank-v1"]) {
    await assert.rejects(store.saveLibrary("runs", "courses"));
    assert.deepEqual(
      (await store.snapshot()).values,
      Object.fromEntries(Object.values(keys).map((key) => [key, key])),
    );
  }
  fail = "";
  const before = await store.snapshot();
  const save = store.saveLibrary("runs", "courses");
  await Promise.all([save, store.setItem(keys.preferences, "new prefs")]);
  assert.deepEqual((await store.snapshot()).values, {
    ...before.values,
    [keys.runs]: "runs",
    [keys.courses]: "courses",
    [keys.preferences]: "new prefs",
  });
  await assert.rejects(store.install(before.version, before.values));
  await store.saveLibrary("more runs", "more courses");
  assert.deepEqual((await store.snapshot()).values, {
    ...before.values,
    [keys.runs]: "more runs",
    [keys.courses]: "more courses",
    [keys.preferences]: "new prefs",
  });
});

test("backup workflow reports changes, rejects stale confirmation and preserves the settings choice", async () => {
  const store = testStore();
  const cache = new Map<string, string>();
  const workflow = backupWorkflow({
    ...store,
    matchStorage: {
      async getItem(k) { return cache.get(k) ?? null; },
      async setItem(k, v) { cache.set(k, v); },
    },
  });
  const incoming = JSON.stringify(backup);
  const stale = await workflow.preview(incoming);
  assert.deepEqual(
    [
      stale.newRuns,
      stale.alreadySaved,
      stale.newCourses,
      stale.newSegments,
      stale.newPlans,
    ],
    [1, 0, 1, 1, 1],
  );
  const cabinet = JSON.stringify({ pins: ["It Begins"], birthday: "2-29" });
  const avatar = JSON.stringify({ colour: "Lilac", hat: "Cap", face: "Wink" });
  await store.setItem(keys.avatar, avatar);
  await store.setItem(keys.cabinet, cabinet);
  await store.setItem(keys.replay, "bookmark");
  await assert.rejects(stale.confirm(true), /Preview again/);
  assert.equal(cache.size, 0);
  const fresh = await workflow.preview(incoming);
  assert.equal(await fresh.confirm(false), 1);
  assert.equal(cache.size, 1);
  await assert.rejects(
    store.setItem(keys.preferences, "stale"),
    /Restore in progress/,
  );
  store.resume();
  assert.equal(await store.getItem(keys.replay), null);
  assert.equal(await store.getItem(keys.avatar), avatar);
  assert.ok(!(await workflow.export()).includes("Lilac"));
  assert.equal(await store.getItem(keys.cabinet), cabinet);
  assert.ok(!(await workflow.export()).includes("birthday"));
  assert.deepEqual(parseBackup(await workflow.export()).settings, defaults);
  const duplicate = await workflow.preview(incoming);
  assert.deepEqual([duplicate.newRuns, duplicate.alreadySaved], [0, 1]);
  await duplicate.confirm(true);
  store.resume();
  assert.deepEqual(
    parseBackup(await workflow.export()).settings,
    backup.settings,
  );
  await store.setItem(keys.targets, JSON.stringify({ broken: {} }));
  await assert.rejects(workflow.export());
  assert.deepEqual(
    parseBackup(await workflow.export(backup.plans)).plans,
    backup.plans,
  );
  assert.equal(
    await store.getItem(keys.targets),
    JSON.stringify({ broken: {} }),
  );
});

test("local and portable libraries reject boolean warnings", () => {
  const malformed = { ...run, warning: false };
  assert.throws(() => decodeRuns(JSON.stringify([malformed])));
  assert.throws(() =>
    parseBackup(JSON.stringify({ ...sample, runs: [malformed] })),
  );
});

test("read-back corruption leaves the original bank active", async () => {
  const data = new Map<string, string>([[keys.runs, "original"]]);
  const store = testStore(data, (key, value) => {
    data.set(key, key === "b:" + keys.courses ? "corrupted" : value);
  });
  await assert.rejects(
    store.saveLibrary("replacement", "courses"),
    /verification failed/,
  );
  assert.deepEqual([...data], [[keys.runs, "original"]]);
});
