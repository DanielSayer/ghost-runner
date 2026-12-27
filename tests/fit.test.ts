import { test } from "node:test";
import assert from "node:assert/strict";
import { fit, outline } from "../src/maps/fit";
import { example } from "../scripts/shareExample";

test("a straight course fits its thumbnail, centred, without invalid points", () => {
  const { points } = example[0];
  const xy = fit(points, 48, 48, 9);
  assert.deepEqual(xy(points[0]).map(Math.round), [24, 39]);
  assert.deepEqual(xy(points[points.length - 1]).map(Math.round), [24, 9]);
  const line = outline(points, xy, 80).split(" ");
  assert.ok(line.length <= 81);
  assert.equal(line[0], "24.0,39.0");
  for (const vertex of line) {
    const values = vertex.split(",");
    assert.equal(values.length, 2);
    for (const value of values)
      assert.ok(value.trim() && Number(value) >= 0 && Number(value) <= 48);
  }
  assert.equal(line.at(-1), "24.0,9.0");
});
test("a stationary recording stays in the middle", () => {
  const [p] = example[0].points;
  assert.deepEqual(fit([p, p], 48, 48, 9)(p), [24, 24]);
});
