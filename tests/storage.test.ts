import { test } from "node:test";
import assert from "node:assert/strict";
import { banks, keys } from "../src/storage/banks";
import { chunked, partSize } from "../src/storage/chunks";

const row = 2 * 1024 * 1024;

// Like Android: any value can be written, but a row over 2 MB can't be read.
function android() {
  const rows = new Map<string, string>();
  let full = false;
  const read = (key: string) => {
    const value = rows.get(key) ?? null;
    if (value !== null && Buffer.byteLength(value) >= row)
      throw Error("Row too big to fit into CursorWindow");
    return value;
  };
  const check = () => {
    if (full) throw Error("database or disk is full");
  };
  return {
    rows,
    fill: (value: boolean) => (full = value),
    store: {
      getItem: async (key: string) => read(key),
      setItem: async (key: string, value: string) => {
        check();
        rows.set(key, value);
      },
      removeItem: async (key: string) => void rows.delete(key),
      getAllKeys: async () => [...rows.keys()],
      multiGet: async (wanted: string[]) =>
        wanted.map((k): [string, string | null] => [k, read(k)]).reverse(),
      multiSet: async (pairs: [string, string][]) => {
        check();
        pairs.forEach(([k, v]) => rows.set(k, v));
      },
      multiRemove: async (old: string[]) => old.forEach((k) => rows.delete(k)),
    },
  };
}
const json = (length: number) => JSON.stringify("x".repeat(length - 2));

test("a library over 2 MB saves and reloads on Android", async () => {
  const runs = json(row * 3);
  const before = android();
  await assert.rejects(
    banks(before.store).saveLibrary(runs, "[]"),
    /Row too big/,
  );

  const { store, rows } = android();
  const saved = banks(chunked(store));
  await saved.saveLibrary(runs, "[]");
  assert.equal(await saved.getItem(keys.runs), runs);
  // Switching banks again leaves one copy.
  const more = json(row * 3 + 9);
  await saved.saveLibrary(more, "[]");
  assert.equal(await saved.getItem(keys.runs), more);
  const size = [...rows.values()].reduce((sum, v) => sum + v.length, 0);
  assert.ok(size < more.length + 100);
});

test("a library saved before values were split still opens and grows", async () => {
  const { store, rows } = android();
  const old = json(row - 100);
  rows.set(keys.runs, old);
  const saved = banks(chunked(store));
  assert.equal(await saved.getItem(keys.runs), old);
  const more = json(row + 100);
  await saved.saveLibrary(more, "[]");
  assert.equal(await saved.getItem(keys.runs), more);
});

test("split values shrink, clear and keep text intact", async () => {
  const { store, rows } = android();
  const saved = chunked(store);
  const emoji = "a" + "🏃".repeat(partSize);
  await saved.setItem("k", emoji);
  assert.equal(await saved.getItem("k"), emoji);
  for (const [key, part] of rows)
    if (key !== "k") assert.ok(part.isWellFormed());
  await saved.setItem("k", json(partSize + 1));
  assert.equal(rows.size, 3);
  await saved.setItem("k", "small");
  assert.deepEqual([...rows], [["k", "small"]]);
  await saved.setItem("k", emoji);
  await saved.setItem("k2", "other");
  await saved.removeItem("k");
  assert.deepEqual([...rows], [["k2", "other"]]);
});

test("a failed save keeps the old value and a missing part is never hidden", async () => {
  const { store, rows, fill } = android();
  const saved = chunked(store);
  const old = json(partSize * 2);
  await saved.setItem("k", old);
  fill(true);
  await assert.rejects(saved.setItem("k", json(partSize * 3)), /full/);
  assert.equal(await saved.getItem("k"), old);
  rows.delete("k#1");
  await assert.rejects(saved.getItem("k"), /incomplete/);
});
