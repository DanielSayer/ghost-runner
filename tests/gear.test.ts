import { test } from "node:test";
import { shoeHistory, toggleRuns } from "../src/gear/history";
import assert from "node:assert/strict";
import { identity, indoorRun, track, type Run } from "../src/engine/recording";
import { shoeTotals, type Shoe } from "../src/gear/gear";
import { createLibraryStore } from "../src/library/libraryStore";
import { libraryStorage } from "../src/library/storage";
import { backupWorkflow } from "../src/settings/backupWorkflow";
import { parseBackup } from "../src/settings/backup";
import { banks, keys } from "../src/storage/banks";

const shoe: Shoe = {
  id: "daily",
  name: "Daily",
  starting: 190000,
  limit: 200000,
  isDefault: true,
  retired: false,
};
const other = { ...shoe, id: "speed", name: "Speed", starting: 0 };
const road = track("Road", [
  { lat: 0, lon: 0, t: 100 },
  { lat: 0, lon: 0.01, t: 400 },
]);
const gym = indoorRun(
  "Gym",
  "treadmill",
  { start: 500, distance: 10000, elapsed: 3200 },
  [],
);
const ids = [road, gym].map(identity);

test("bulk selection groups by local month, protects other assignments and separates years", () => {
  const run = (year: number, month: number, day: number) => ({
    ...gym,
    start: new Date(year, month, day, 12).getTime() / 1000,
  });
  const a = run(2025, 11, 31),
    b = run(2026, 0, 1),
    c = run(2026, 0, 2),
    d = run(2026, 1, 1);
  const runs = [a, b, c, d, road, gym];
  const gear = {
    shoes: [shoe, other],
    assignments: {
      [identity(a)]: null,
      [identity(road)]: other.id,
      [identity(gym)]: shoe.id,
    },
  };
  const history = shoeHistory(runs, gear, shoe.id, "Unassigned", 2026);
  assert.deepEqual(history.years, [2026, 2025]);
  assert.deepEqual(history.matches, [d, c, b]);
  const months = history.rows.flatMap((row) => ("ids" in row ? [row.ids] : []));
  assert.deepEqual(months, [[identity(d)], [identity(c), identity(b)]]);
  const some = new Set([identity(d), identity(b)]);
  const all = toggleRuns(some, months[1]);
  assert.equal(all.size, 3);
  assert.deepEqual([...toggleRuns(all, months[1])], [identity(d)]);
  assert.deepEqual(shoeHistory(runs, gear, shoe.id, "Other pairs").matches, [
    road,
  ]);
  assert.deepEqual(shoeHistory(runs, gear, shoe.id, "This pair").matches, [
    gym,
  ]);
});

async function fixture() {
  const data = new Map<string, string>();
  let full = false;
  const storage = banks({
    async getItem(k) {
      return data.get(k) ?? null;
    },
    async setItem(k, v) {
      if (full && k.endsWith(keys.gear)) throw Error("full");
      data.set(k, v);
    },
    async removeItem(k) {
      data.delete(k);
    },
  });
  const store = createLibraryStore(libraryStorage(storage), async () => []);
  await store.load();
  const current = () => store.snapshot().library;
  return {
    store,
    storage,
    backup: backupWorkflow(storage),
    current,
    totals: () => shoeTotals(current().gear, current().runs),
    add: (...runs: Run[]) =>
      store.importRuns(async () =>
        runs.map((run) => ({ name: run.name, run })),
      ),
    save: (shoe: Shoe) => store.editGear({ action: "save", shoe }),
    fill: () => {
      full = true;
    },
  };
}

test("default only applies on first import, including treadmills, with stable edits across refresh and restart", async () => {
  const { store, add, save, totals, current } = await fixture();
  await add(road);
  await save(shoe);
  await add(gym, road, gym);
  assert.deepEqual(totals(), [{ shoe, count: 1, distance: 200000, wear: 1 }]);
  await save(other);
  assert.equal(current().gear.shoes[0].isDefault, false);
  await store.load();
  await add(
    { ...gym, session: { ...gym.session, avgHr: 142 } },
    { ...road, session: { avgHr: 130 } },
  );
  assert.deepEqual(current().gear.assignments, { [ids[1]]: shoe.id });
  assert.equal(
    await store.editGear({ action: "assign", runIds: ids, id: other.id }),
    true,
  );
  await store.load();
  assert.equal(totals()[0].distance, shoe.starting);
  assert.equal(totals()[1].distance, road.distance + gym.distance);
  await store.editGear({ action: "assign", runIds: [ids[0]], id: shoe.id });
  assert.equal(totals()[0].distance, shoe.starting + road.distance);
  const run = current().runs.find((r) => r.indoor)!;
  assert.equal(await store.editRun({ action: "delete", run }), true);
  await store.load();
  assert.equal(totals()[1].count, 0);
  assert.equal(ids[1] in current().gear.assignments, false);
});

test("retire, reactivate and delete preserve saved runs and stop automatic assignment", async () => {
  const { store, add, save, totals, current } = await fixture();
  await save(shoe);
  await add(road);
  const retired = {
    ...shoe,
    retired: true,
    isDefault: false,
    name: "Old pair",
    starting: 3000,
  };
  await save(retired);
  await add(gym);
  assert.equal(totals()[0].distance, 3000 + road.distance);
  const assign = { action: "assign", id: shoe.id, runIds: ids } as const;
  assert.equal(await store.editGear(assign), false);
  await save({ ...retired, retired: false });
  assert.equal(await store.editGear(assign), true);
  const runs = current().runs;
  assert.equal(await store.editGear({ action: "delete", id: shoe.id }), true);
  assert.equal(current().runs, runs);
  await store.load();
  assert.equal(current().runs.length, 2);
  assert.deepEqual(totals(), []);
  assert.deepEqual(Object.values(current().gear.assignments), [null, null]);
});

test("shoe write failure rolls back both assignments and imports, including indoor-only batches", async () => {
  const { store, add, save, current, fill } = await fixture();
  await save(shoe);
  fill();
  assert.equal((await add(gym)).status, "failed");
  assert.equal(await save(other), false);
  await store.load();
  assert.equal(current().runs.length, 0);
  assert.deepEqual(current().gear, { shoes: [shoe], assignments: {} });
});

test("merge fills missing links on duplicates, keeps local edits and explicit clears, and restores defaults into an empty library", async () => {
  const source = await fixture();
  await source.save(shoe);
  await source.add(road, gym);
  const raw = await source.backup.export();
  const fresh = await fixture();
  const preview = await fresh.backup.preview(raw);
  assert.equal(preview.newShoes, 1);
  assert.equal(preview.newAssignments, 2);
  await preview.confirm(false);
  fresh.storage.resume();
  await fresh.store.load();
  assert.deepEqual(fresh.current().gear, source.current().gear);
  const local = await fixture();
  await local.add(road, gym);
  await local.save({ ...shoe, name: "Local" });
  await local.save(other);
  await local.store.editGear({ action: "assign", id: null, runIds: [ids[0]] });
  for (let i = 0; i < 2; i++) {
    await (await local.backup.preview(raw)).confirm(false);
    local.storage.resume();
    await local.store.load();
  }
  assert.deepEqual(local.current().gear, {
    shoes: [{ ...shoe, name: "Local", isDefault: false }, other],
    assignments: { [ids[0]]: null, [ids[1]]: shoe.id },
  });
  assert.equal(local.current().runs.length, 2);
});

test("old backups work and strict parsing rejects unknown, inconsistent or dangling gear", async () => {
  const f = await fixture();
  await f.save(shoe);
  await f.add(road);
  const { gear, ...legacy } = JSON.parse(await f.backup.export());
  assert.deepEqual(parseBackup(JSON.stringify(legacy)).gear, {
    shoes: [],
    assignments: {},
  });
  for (const invalid of [
    null,
    { ...gear, unknown: 1 },
    { ...gear, assignments: { missing: shoe.id } },
    { ...gear, assignments: { [ids[0]]: "missing" } },
    ...[
      [shoe, shoe],
      [shoe, other],
      [{ ...shoe, retired: true }],
      [{ ...shoe, name: " " }],
      [{ ...shoe, limit: 0 }],
      [{ ...shoe, starting: -1 }],
      [{ ...shoe, extra: 1 }],
    ].map((shoes) => ({ ...gear, shoes })),
  ])
    assert.throws(
      () => parseBackup(JSON.stringify({ ...legacy, gear: invalid })),
      /shoe data/,
    );
});
