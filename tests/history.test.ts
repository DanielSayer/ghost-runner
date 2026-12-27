import { test } from "node:test";
import { bestSections } from "../src/library/theoretical";
import { recordedSplits } from "../src/library/splitTiming";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import { decodeCourses, reconcile, statistics } from "../src/library/history";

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
  assert.equal(restored.groups[0].named, true);
  assert.equal(initial.groups[0].named, false);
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
  assert.deepEqual(stats.chronological, [a, b, c]);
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
  const slower = run(1, 630);
  const fast = recordedSplits(a, b);
  const valid = recordedSplits(a, slower);
  assert.ok(fast[0].gap);
  assert.ok(fast[0].elapsed < valid[0].elapsed);
  assert.equal(bestSections([fast, valid])[0].run, slower);
});
test("invalid course metadata is rejected instead of overwritten", () => {
  assert.deepEqual(decodeCourses(null), []);
  for (const raw of ["{}", "null", '[{"id":"x"}]'])
    assert.throws(() => decodeCourses(raw));
});

test("regrouping assigns a name once and remains stable on subsequent loads", () => {
  const a = run(0),
    b = run(1, 600, 1);
  const initial = reconcile([a], []);
  initial.records[0].name = "Original course";
  const both = reconcile([b], []);
  // Simulate a prior grouping whose members now separate after a refresh.
  initial.records[0].members.push(...both.records[0].members);
  const split = reconcile([a, b], initial.records);
  const again = reconcile([b, a], decodeCourses(JSON.stringify(split.records)));
  assert.deepEqual(
    again.groups.map((g) => [g.id, g.name]),
    split.groups.map((g) => [g.id, g.name]),
  );
  assert.equal(
    again.groups.filter((g) => g.name === "Original course").length,
    1,
  );
  assert.equal(
    new Set(again.records.flatMap((r) => r.members)).size,
    again.records.flatMap((r) => r.members).length,
  );
});

test("aligned splits compare GPS sections when recorded route distances differ", () => {
  const a = run(0),
    raw = run(1, 630);
  const b = track(
    "synthetic variation",
    raw.points.map((p) => ({
      lat: p.lat,
      lon: p.lon * 1.005,
      t: raw.start + p.t,
    })),
  );
  const splits = recordedSplits(a, b);
  assert.ok(splits.length > 1);
  assert.equal(splits.at(-1)?.to, a.distance);
  const crossing = (1000 / b.distance) * b.duration;
  assert.ok(Math.abs(splits[0].end - crossing) < 0.01);
  assert.equal(
    splits.reduce((sum, s) => sum + s.seconds, 0),
    Math.round(b.duration),
  );
});
import { courseResult } from "../src/summary/courseResult";

test("historical PB and previous ignore later attempts while rank includes them", () => {
  const a = run(1, 600),
    b = run(2, 630),
    c = run(3, 590),
    d = run(4, 550);
  const attempts = [d, a, c, b];
  const result = courseResult(c, attempts);
  assert.equal(result.rank, 2);
  assert.equal(result.badge, "New PB");
  assert.deepEqual(
    result.comparisons.map((x) => [x.baseline, x.ghost.start, x.difference]),
    [
      ["previous", b.start, -40],
      ["pb", a.start, -10],
    ],
  );
  assert.ok(result.insights[0].gain > 0);
  assert.deepEqual(courseResult(a, attempts).comparisons, []);
});
test("rounded ties combine replay options and GPS gaps suppress observations", () => {
  const a = run(1),
    b = run(2, 600.3);
  const result = courseResult(b, [b, a]);
  assert.equal(result.tied, true);
  assert.equal(result.badge, "Matched PB");
  assert.equal(result.comparisons.length, 1);
  assert.equal(result.comparisons[0].baseline, "both");
  assert.equal(result.comparisons[0].difference, 0);
  assert.deepEqual(result.insights, []);
  const slow = run(3, 660);
  assert.ok(courseResult(slow, [slow, a]).insights[0].gain < 0);
  slow.warning = "GPS gap";
  assert.deepEqual(courseResult(slow, [slow, a]).insights, []);
});

test("course favourites survive reload and removal of the first attempt", () => {
  const a = run(1),
    b = run(2);
  const initial = reconcile([a, b], []);
  assert.equal(initial.groups[0].favourite, false);
  initial.records[0].favourite = true;
  const loaded = decodeCourses(JSON.stringify(initial.records));
  assert.equal(reconcile([b], loaded).groups[0].favourite, true);
});
