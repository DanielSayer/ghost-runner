import assert from "node:assert/strict";
import { test } from "node:test";
import { track } from "../src/engine/recording";
import {
  editSaved,
  mergeResults,
  recordMatches,
  seedMatch,
  unmatched,
} from "../src/segments/catalog";
import { definition, type Result } from "../src/segments/model";
import { defaults, units } from "../src/settings/preferences";

const miles = units({ ...defaults, distance: "mi" });
const kilometres = units({ ...defaults, distance: "km" });
const run = track("route", [
  { lat: 0, lon: 0, t: 0 },
  { lat: 0, lon: 0.006, t: 120 },
]);
const span = { from: 0, to: 500 };
const original = definition(run, span, "500 m shared path");
const discovered: Result = {
  route: { ...original, source: run, kind: "shared path" },
  efforts: [{ ...span, source: run, start: 0, end: 90, uncertain: false }],
};

test("saving a displayed discovery preserves the literal name and seeds its match", () => {
  const [display] = mergeResults([], undefined, [discovered], miles);
  const saved = editSaved([], display.route, false)!;
  assert.deepEqual(saved, [{ ...original, name: "0.31 mi shared path" }]);
  assert.deepEqual(unmatched(saved, [run]), saved);
  const cache = seedMatch(undefined, display.route, [discovered]);
  assert.deepEqual(unmatched(saved, [run], cache), []);
  const merged = mergeResults(saved, cache, [discovered], kilometres);
  assert.deepEqual(merged, [
    { route: { ...saved[0], source: run }, efforts: discovered.efforts },
  ]);
  assert.deepEqual(editSaved(saved, display.route, true), []);
});

test("unavailable sources and previously attempted misses require no matching", () => {
  assert.deepEqual(unmatched([original], []), []);
  const cache = recordMatches(undefined, [original], []);
  assert.deepEqual(unmatched([original], [run], cache), []);
  assert.deepEqual(mergeResults([original], cache, [], kilometres), []);
});
