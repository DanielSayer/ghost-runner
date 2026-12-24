import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/race";
import { identity } from "../src/library/catalog";
import { reconcile } from "../src/library/history";
import { defaultPlan } from "../src/target/plan";
import {
  combine,
  fromStorage,
  parseBackup,
  values,
} from "../src/settings/backup";
import { banks, keys } from "../src/settings/banks";
import { defaults, units, streets, mile } from "../src/settings/preferences";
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
