import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import { decodeRuns } from "../src/library/decodeRuns";
import { chronological, decodeCourses } from "../src/library/history";
import { latestComparison, priorAttempts } from "../src/library/discovery";
import { observedHeartRate } from "../src/library/trends";

const attempt = (lon: number) =>
  track("Morning", [
    { lat: 0, lon, t: 1, hr: 100 },
    { lat: 0, lon: lon + 0.0005, t: 11, hr: 140 },
  ]);

test("local library accepts legacy sessions but rejects malformed metadata", () => {
  const run = attempt(0);
  const read = (fields: object) =>
    decodeRuns(JSON.stringify([{ ...run, ...fields }]));
  assert.equal(
    read({ session: { sport: "running" } })[0].session?.sport,
    "running",
  );
  for (const warning of [false, 0, null]) {
    assert.throws(() => read({ warning }), /Unreadable saved runs/);
  }
  for (const session of [
    false,
    0,
    null,
    [],
    "run",
    { start: "1" },
    { elapsed: null },
  ]) {
    assert.throws(() => read({ session }), /Unreadable saved runs/);
  }
  const course = { id: "c", name: "Hill", fallback: "Hill", members: [] };
  assert.deepEqual(decodeCourses(JSON.stringify([course])), [course]);
  assert.throws(
    () => decodeCourses(JSON.stringify([{ ...course, favourite: "true" }])),
    /Unreadable saved courses/,
  );
});

test("equal-start PB and previous ties use the same order regardless of input", () => {
  const [a, b] = [attempt(0), attempt(0.00001)].sort(chronological);
  const latest = { ...a, start: 100 };
  for (const runs of [
    [a, b],
    [b, a],
  ]) {
    assert.deepEqual(priorAttempts(latest, runs), { previous: b, best: b });
    assert.equal(latestComparison([latest, ...runs]).previous, b);
  }
});

test("heart rate clips linear intervals and requires 80 percent coverage", () => {
  const { points } = attempt(0);
  assert.equal(observedHeartRate(points, 2, 6), 116);
  assert.equal(observedHeartRate(points, 0, 12.5), 120);
  assert.equal(observedHeartRate(points, 0, 13), undefined);
});
