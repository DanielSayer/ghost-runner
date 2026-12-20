import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/race";
import {
  decodeCourses,
  reconcile,
  recordedSplits,
  statistics,
} from "../src/history";

function run(day: number, seconds = 600, offset = 0) {
  return track(
    "synthetic",
    Array.from({ length: 301 }, (_, i) => ({
      lat: offset,
      lon: i / 15000,
      t: 1600000000 + day * 86400 + (i * seconds) / 300,
    })),
  );
}
test("course name survives restarts, reordering, import and deleting its original anchor", () => {
  const a = run(0),
    b = run(1),
    c = run(2),
    other = run(3, 600, 1);
  const initial = reconcile([a, b], []);
  const id = initial.groups[0].id;
  initial.records[0].name = "Test course";
  const loaded = decodeCourses(JSON.stringify(initial.records));
  const imported = reconcile([other, c, b, a], loaded);
  assert.equal(
    imported.groups.find((g) => g.runs.includes(a))?.name,
    "Test course",
  );
  const deleted = reconcile([c, b, other], imported.records);
  assert.equal(deleted.groups.find((g) => g.id === id)?.name, "Test course");
  const restored = reconcile([a], reconcile([], deleted.records).records);
  assert.equal(restored.groups[0].name, "Test course");
});
test("refresh preserves identity and default names do not depend on list position", () => {
  const a = run(1),
    b = run(2, 600, 1);
  const initial = reconcile([a], []);
  const next = reconcile([b, JSON.parse(JSON.stringify(a))], initial.records);
  assert.equal(next.groups[1].id, initial.groups[0].id);
  assert.equal(next.groups[1].name, initial.groups[0].name);
});
test("statistics use displayed seconds, competition rank, arithmetic mean and chronological order", () => {
  const a = run(0, 600.1),
    b = run(1, 600.4),
    c = run(2, 610);
  const stats = statistics([c, a, b]);
  assert.equal(stats.latest, c);
  assert.equal(stats.best, 600);
  assert.equal(stats.rank(a), 1);
  assert.equal(stats.rank(b), 1);
  assert.equal(stats.rank(c), 3);
  assert.ok(stats.tied(a));
  assert.equal(stats.average, (a.duration + b.duration + c.duration) / 3);
  const single = statistics([a]);
  assert.equal(single.rank(a), 1);
  assert.equal(single.best, 600);
});
test("aligned split clocks sum to finish and use one set of course boundaries", () => {
  const a = run(0, 600),
    b = run(1, 630);
  const splits = recordedSplits(a, b);
  assert.equal(
    splits.reduce((n, s) => n + s.seconds, 0),
    Math.round(b.duration),
  );
  assert.deepEqual(
    splits.map((s) => [s.from, s.to]),
    recordedSplits(a, a).map((s) => [s.from, s.to]),
  );
  assert.ok(splits.every((s) => !s.gap));
  assert.equal(recordedSplits(a, run(3, 600, 1)).length, 0);
});
test("GPS gaps cannot set a recorded best split", () => {
  const a = run(0);
  const b = { ...a, points: a.points.filter((_, i) => i < 90 || i > 110) };
  assert.ok(recordedSplits(a, b).some((s) => s.gap));
});
test("invalid course metadata is rejected instead of overwritten", () => {
  assert.deepEqual(decodeCourses(null), []);
  for (const raw of ["{}", "null", '[{"id":"x"}]'])
    assert.throws(() => decodeCourses(raw));
});
