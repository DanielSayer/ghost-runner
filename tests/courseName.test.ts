import { test } from "node:test";
import assert from "node:assert/strict";
import {
  displayCourseName,
  generatedCourseName,
} from "../src/library/courseName";

test("generated course names retain their stored format and display in the selected units", () => {
  const name = generatedCourseName(5000);
  assert.equal(name, "5.00 km course");
  assert.equal(displayCourseName(name, false, 1000), name);
  assert.equal(displayCourseName(name, false, 1609.344), "3.11 mi course");
  assert.equal(displayCourseName(name, true, 1609.344), name);
  assert.equal(displayCourseName("5 km course", true, 1609.344), "5 km course");
});
