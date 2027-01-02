import { test } from "node:test";
import assert from "node:assert/strict";
import { identity, track } from "../src/engine/recording";
import { createLibraryStore } from "../src/library/libraryStore";
import { libraryStorage } from "../src/library/storage";

const run = track("Original", [
  { lat: 0, lon: 0, t: 100 },
  { lat: 0, lon: 0.001, t: 200 },
]);
const runsKey = "ghost-runs-v1";
const coursesKey = "ghost-courses-v1";
const file = { name: "run.gpx", run };

test("a run log survives reload and watch refresh and can be cleared without changing the recording", async () => {
  const { store } = fixture();
  const latest = () => store.snapshot().library.runs[0];
  await store.load();
  const original = latest();
  const log = { type: "Tempo", exertion: 7, notes: "Strong\nfinish" } as const;
  assert.equal(
    await store.editRun({
      action: "log",
      run: original,
      log: { ...log, notes: "  Strong\nfinish  " },
    }),
    true,
  );
  assert.equal(latest().points, original.points);
  assert.equal(
    await store.editRun({ action: "log", run: original, log: {} }),
    false,
  );
  await store.load();
  assert.deepEqual(latest().log, log);
  const result = await store.importRuns(async () => [
    { ...file, run: { ...run, session: { avgHr: 143 } } },
  ]);
  assert.equal(result.status, "saved");
  assert.equal(latest().session?.avgHr, 143);
  assert.equal(identity(latest()), identity(original));
  assert.deepEqual(latest().log, log);
  assert.equal(
    await store.editRun({
      action: "log",
      run: latest(),
      log: { exertion: 11 },
    }),
    false,
  );
  assert.equal(
    await store.editRun({ action: "log", run: latest(), log: { notes: "  " } }),
    true,
  );
  await store.load();
  assert.equal(latest().log, undefined);
});

function fixture(saved = [run]) {
  const values = new Map([[runsKey, JSON.stringify(saved)]]);
  let unreadable = false;
  let full = false;
  let rejected = 0;
  let rejectStage = false;
  const storage = libraryStorage({
    async getItem(key) {
      if (unreadable && key === coursesKey) throw Error("read failed");
      return values.get(key) ?? null;
    },
    async setItem(key, value) {
      if (full && key === coursesKey) {
        rejected++;
        throw Error("full");
      }
      if (value === null) values.delete(key);
      else values.set(key, value);
    },
    async saveLibrary(runs, courses) {
      if (rejectStage) throw Error("full");
      values.set(coursesKey, courses);
      values.set(runsKey, runs);
    },
  });
  const store = createLibraryStore(storage, async () => []);
  return {
    storage,
    store,
    values,
    failReads(value: boolean) {
      unreadable = value;
    },
    rejectedCourseWrites: () => rejected,
    failCourseWrites() {
      full = true;
    },
    failStaging() {
      rejectStage = true;
    },
  };
}

test("a failed reconciliation write is retried on the next runs-only edit", async () => {
  const { store, values, failCourseWrites, rejectedCourseWrites } = fixture();
  failCourseWrites();
  await store.load();
  const { library, failed } = store.snapshot();
  assert.equal(failed, false);
  assert.equal(library.runs.length, 1);
  assert.equal(library.groups.length, 1);
  assert.equal(rejectedCourseWrites(), 1);
  assert.equal(values.has(coursesKey), false);
  assert.equal(
    await store.editRun({
      action: "rename",
      run: library.runs[0],
      name: "Renamed",
    }),
    true,
  );
  assert.equal(JSON.parse(values.get(runsKey)!)[0].name, "Renamed");
  assert.deepEqual(JSON.parse(values.get(coursesKey)!), library.records);
});

test("a failed metadata read blocks edits, imports and storage writes until retry", async () => {
  const { storage, store, values, failReads } = fixture();
  await store.load();
  const original = store.snapshot().library;
  failReads(true);
  await store.load();
  assert.equal(store.snapshot().failed, true);
  assert.equal(
    await store.editRun({ action: "delete", run: original.runs[0] }),
    false,
  );
  await assert.rejects(
    storage.saveLibrary([], original.records),
    /Read the library/,
  );
  assert.deepEqual(
    await store.importRuns(() => assert.fail("reader must wait for load")),
    { status: "busy" },
  );
  assert.equal(JSON.parse(values.get(runsKey)!).length, 1);
  failReads(false);
  await store.load();
  assert.equal(
    await store.editRun({
      action: "delete",
      run: store.snapshot().library.runs[0],
    }),
    true,
  );
});

test("an overlapping import leaves its reader untouched and can retry", async () => {
  const { store } = fixture([]);
  await store.load();
  let finish!: (files: (typeof file)[]) => void;
  const first = store.importRuns(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  let reads = 0;
  const shared = async () => {
    reads++;
    return [file];
  };
  assert.deepEqual(await store.importRuns(shared), { status: "busy" });
  assert.equal(reads, 0);
  assert.equal(await store.editCourse("any", { favourite: true }), false);
  finish([]);
  assert.deepEqual(await first, { status: "cancelled" });
  assert.equal((await store.importRuns(shared)).status, "saved");
  assert.equal((await store.importRuns(shared)).status, "unchanged");
  assert.equal(reads, 2);
});

test("import distinguishes reader and persistence failures and retains the prior library", async () => {
  const prior = track("Saved", [
    { lat: 0, lon: 0, t: 300 },
    { lat: 0, lon: 0.001, t: 400 },
  ]);
  const { store, values, failStaging } = fixture([prior]);
  const saved = JSON.parse(values.get(runsKey)!);
  function assertRetained() {
    assert.deepEqual(store.snapshot().library.runs, saved);
    assert.deepEqual(JSON.parse(values.get(runsKey)!), saved);
  }
  await store.load();
  assert.deepEqual(
    await store.importRuns(async () => {
      throw Error("read");
    }),
    {
      status: "failed",
      step: "read",
      outcomes: [],
      error: Error("read"),
    },
  );
  assertRetained();
  failStaging();
  const result = await store.importRuns(async () => [file]);
  assert.equal(result.status, "failed");
  assert.equal(result.step, "save");
  assert.equal(result.outcomes[0].status, "Failed");
  assert.equal(result.outcomes[0].error, "Not saved.");
  assertRetained();
});
