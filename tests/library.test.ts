import { orderedWriter } from "../src/storage/orderedWriter";
import { test } from "node:test";
import assert from "node:assert/strict";
import { batch } from "../src/library/catalog";
import { decodeRuns } from "../src/library/decodeRuns";
import { track } from "../src/engine/recording";

const run = track("Saved", [
  { lat: 0, lon: 0, t: 1 },
  { lat: 0, lon: 0.001, t: 31 },
]);
test("mixed imports preserve order, existing names and successful recordings", () => {
  const saved = [{ ...run, gpsStart: undefined }];
  const other = track("Another", [
    { lat: 0, lon: 0, t: 100 },
    { lat: 0, lon: 0.001, t: 141 },
  ]);
  const result = batch(saved, [
    { name: "bad.gpx", error: "Invalid GPX file." },
    { name: "original.fit", run: { ...run, name: "New name" } },
    { name: "another.fit", run: other },
    { name: "copy.fit", run: other },
  ]);
  assert.deepEqual(
    result.outcomes.map((o) => o.status),
    ["Failed", "Refreshed", "Imported", "Already saved"],
  );
  assert.deepEqual(result.runs, [other, run]);
  assert.equal(saved[0].gpsStart, undefined);
  assert.equal(
    batch(result.runs, [{ name: "again.fit", run }]).runs,
    result.runs,
  );
});
test("unreadable saves are never treated as an empty library", () => {
  assert.deepEqual(decodeRuns(null), []);
  assert.deepEqual(decodeRuns(JSON.stringify([run]))[0].points, run.points);
  for (const invalid of [
    "",
    "null",
    "{}",
    "[",
    JSON.stringify([run, { ...run, points: [null, null] }]),
  ])
    assert.throws(() => decodeRuns(invalid));
});
test("an in-flight bookmark cannot overtake deletion and failed writes can retry", async () => {
  const calls: number[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const write = orderedWriter(async (value: number) => {
    if (value === 1) await gate;
    calls.push(value);
    if (value === 2) throw Error("storage unavailable");
  });
  const first = write(1);
  const failed = assert.rejects(write(2), /storage unavailable/);
  const clear = write(0);
  await Promise.resolve();
  assert.deepEqual(calls, []);
  release();
  await Promise.all([first, failed, clear]);
  assert.deepEqual(calls, [1, 2, 0]);
});
