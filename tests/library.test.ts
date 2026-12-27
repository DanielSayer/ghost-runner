import { banks, keys } from "../src/storage/banks";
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
test("bank writes preserve order across a rejected save", async () => {
  const calls: number[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const store = banks({
    async getItem() {
      return null;
    },
    async removeItem() {},
    async setItem(_, raw) {
      const value = Number(raw);
      if (value === 1) await gate;
      calls.push(value);
      if (value === 2) throw Error("storage unavailable");
    },
  });
  const write = (n: number) => store.setItem(keys.preferences, String(n));
  const first = write(1);
  const failed = assert.rejects(write(2), /storage unavailable/);
  const clear = write(0);
  await Promise.resolve();
  assert.deepEqual(calls, []);
  release();
  await Promise.all([first, failed, clear]);
  assert.deepEqual(calls, [1, 2, 0]);
});

test("a failed cleanup is retried only on the inactive bank after a successful switch", async () => {
  const data = new Map<string, string>([[keys.runs, "old"]]);
  let fail = true;
  const store = banks({
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      if (key === keys.runs && fail) throw Error("busy");
      data.delete(key);
    },
  });
  await store.saveLibrary("new", "courses");
  assert.equal(await store.getItem(keys.runs), "new");
  assert.equal(data.get(keys.runs), "old");
  fail = false;
  await store.setItem(keys.runs, "edited");
  assert.equal(data.has(keys.runs), false);
  assert.equal(await store.getItem(keys.runs), "edited");
});
