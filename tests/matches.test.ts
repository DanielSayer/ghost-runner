import { test } from "node:test";
import assert from "node:assert/strict";
import { track, identity } from "../src/engine/recording";
import { prepareMatches } from "../src/library/matches";
import { reconcile } from "../src/library/history";
import { libraryStorage } from "../src/library/storage";
import { keys } from "../src/storage/banks";

async function prepare(...args: Parameters<typeof prepareMatches>) {
  const result = await prepareMatches(...args);
  await result.persist();
  return result.computed;
}

function route(t: number, offset: number) {
  return track(
    "Run",
    [0, 1, 2, 3].map((i) => ({
      lat: offset / 111195,
      lon: i / 1000,
      t: t + i,
    })),
  );
}
function cache() {
  const data = new Map<string, string>();
  return {
    data,
    async getItem(k: string) {
      return data.get(k) ?? null;
    },
    async setItem(k: string, v: string) {
      data.set(k, v);
    },
  };
}

test("remembered pairs preserve non-transitive groups, names and favourites through insertion and deletion", async () => {
  const store = cache();
  const runs = [route(100, 0), route(200, 25), route(300, 50)];
  const records = reconcile(runs, []).records.map((r, i) => ({
    ...r,
    name: "Course " + i,
    favourite: true,
  }));
  const expected = reconcile(runs, records);
  assert.deepEqual(
    expected.groups.map((g) => g.runs.length),
    [2, 1],
  );
  assert.equal(await prepare(runs, store), 3);
  const fresh = structuredClone(runs);
  assert.equal(await prepare(fresh, store), 0);
  assert.deepEqual(reconcile(fresh, records), expected);
  fresh.push(route(400, 10));
  assert.equal(await prepare(fresh, store), 3);
  assert.deepEqual(
    reconcile(fresh, records),
    reconcile(structuredClone(fresh), records),
  );
  fresh.splice(1, 1);
  assert.equal(await prepare(fresh, store), 0);
  assert.deepEqual(
    reconcile(fresh, records),
    reconcile(structuredClone(fresh), records),
  );
  assert.equal(await prepare(runs, store), 2);
});

test("reuse ignores labels and sensors but checks session coverage and cumulative GPS distance", async () => {
  const store = cache();
  const a = route(100, 0),
    b = route(200, 0);
  await prepare([a, b], store);
  const edited = {
    ...a,
    name: "New",
    log: { notes: "Good" },
    points: a.points.map((p) => ({ ...p, hr: 130 })),
  };
  assert.equal(await prepare([edited, b], store), 0);
  const longer = { ...edited, duration: a.duration + 31 };
  assert.equal(identity(longer), identity(a));
  assert.equal(await prepare([longer, b], store), 1);
  assert.equal(reconcile([longer, b], []).groups.length, 2);
  const changed = {
    ...longer,
    points: longer.points.map((p) => ({ ...p, d: p.d * 2 })),
  };
  assert.equal(await prepare([changed, b], store), 1);
});

test("cache loss, corruption and storage failures leave library loads intact", async () => {
  const runs = [route(100, 0), route(200, 0)];
  const store = cache();
  await prepare(runs, store);
  const [[key, value]] = store.data;
  const [hash, body] = JSON.parse(value);
  store.data.set(key, JSON.stringify([hash, body.replace("100/", "101/")]));
  assert.equal(await prepare(runs, store), 1);
  store.data.set(key, "{");
  assert.equal(await prepare(runs, store), 1);
  store.data.clear();
  store.data.set("ghost-route-matches-v0", value);
  assert.equal(await prepare(runs, store), 1);
  assert.equal(await prepare(structuredClone(runs), store), 0);
  const fail = async () => {
    throw Error("Unavailable");
  };
  const storage = libraryStorage({
    getItem: async (k) => (k === keys.runs ? JSON.stringify(runs) : null),
    setItem: async () => {},
    saveLibrary: async () => {},
    matchStorage: { getItem: fail, setItem: fail },
  });
  const result = await storage.readLibrary();
  assert.deepEqual(result.groups, reconcile(result.runs, []).groups);
  assert.deepEqual(
    (await storage.saveLibrary(result.runs, result.records)).groups,
    result.groups,
  );
});

test("recording identity keeps the hash stored in bookmarks, courses and shoes", () => {
  const run = route(1700000000.25, 12.5);
  let a = 2166136261,
    b = 5381;
  for (const p of run.points)
    for (const c of [p.lat, p.lon, run.start + p.t].join(",") + ";") {
      a = Math.imul(a ^ c.charCodeAt(0), 16777619);
      b = Math.imul(b, 33) ^ c.charCodeAt(0);
    }
  assert.equal(identity(run), [run.gpsStart, 4, a, b].join("/"));
});
