import { test } from "node:test";
import assert from "node:assert/strict";
import { changedImport, shouldDismissImport } from "../src/imports/results";

test("Home opens the receipt only for new or refreshed runs", () => {
  assert.equal(changedImport("Imported"), true);
  assert.equal(changedImport("Refreshed"), true);
  assert.equal(changedImport("Already saved"), false);
  assert.equal(changedImport("Failed"), false);
});

test("completed import attempts return home while cancellation and contention stay put", () => {
  assert.equal(shouldDismissImport("saved"), true);
  assert.equal(shouldDismissImport("unchanged"), true);
  assert.equal(shouldDismissImport("failed"), true);
  assert.equal(shouldDismissImport("cancelled"), false);
  assert.equal(shouldDismissImport("busy"), false);
});
