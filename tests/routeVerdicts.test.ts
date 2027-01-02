import { test } from "node:test";
import assert from "node:assert/strict";
import { syntheticLoops } from "../scripts/syntheticLoops";
import { compare, routeGrids, routeMismatch } from "../src/engine/alignment";

test("course verdicts agree with full replay projection", () => {
  const [a, b] = syntheticLoops(2);
  const cases = [
    b,
    { ...b, duration: b.duration + 31 },
    ...[7, 15, 34, 36, 55].map((m) => ({
      ...b,
      points: b.points.map((p, i) => ({
        ...p,
        lat: p.lat + (i > 300 && i < 600 ? m / 111195 : 0),
      })),
    })),
    { ...b, points: b.points.filter((_, i) => i < 300 || i > 390) },
  ];
  for (const other of cases) {
    assert.equal(routeMismatch(a, other), compare(a, other).reason);
    assert.equal(routeMismatch(other, a), compare(other, a).reason);
  }
});

test("a shared sample anchor preserves full projection verdicts across a batch", () => {
  const runs = syntheticLoops(5);
  const grids = routeGrids();
  for (const [i, run] of runs.entries())
    for (const other of runs.slice(0, i))
      assert.equal(
        routeMismatch(run, other, grids),
        compare(run, other).reason,
      );
});
