import test from "node:test";
import assert from "node:assert/strict";
import { bestEffort } from "../src/engine/bestEffort";
import type { Run } from "../src/engine/recording";

type Step = [metres: number, seconds: number, repeats?: number];
function recording(...steps: Step[]): Run {
  let d = 0,
    t = 0;
  const points = [{ d, t, lat: 0, lon: 0 }];
  for (const [metres, seconds, repeats = 1] of steps) {
    for (let i = 0; i < repeats; i++) {
      d += metres;
      t += seconds;
      points.push({ d, t, lat: 0, lon: d / 111195 });
    }
  }
  return { name: "Test", start: 0, points, distance: d, duration: t };
}

function fastest(distance: number, ...steps: Step[]) {
  const work = bestEffort(recording(...steps), distance);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

test("the fastest 5 km can sit between a warm-up and cool-down", () => {
  assert.equal(fastest(5000, [10, 4, 250], [10, 2, 500], [10, 5, 250]), 1000);
});

test("either edge can fall halfway between fixes", () => {
  assert.equal(fastest(1000, [20, 10], [10, 2, 99], [10, 6]), 203);
  assert.equal(fastest(1000, [10, 6], [10, 2, 99], [20, 10]), 203);
});

test("exact distance counts, including fractional metres, without rounding up a short run", () => {
  assert.equal(fastest(21097.5, [30, 10, 703], [7.5, 2.5]), 7032.5);
  assert.equal(fastest(21097.5, [30, 10, 703], [7.4, 2.5]), undefined);
});

test("count stationary fixes inside an effort but allow starting after or finishing before a pause", () => {
  const pause: Step = [0, 10, 4];
  assert.equal(fastest(1000, [10, 3, 50], pause, [10, 3, 50]), 340);
  assert.equal(fastest(1000, pause, [10, 3, 100], pause), 300);
});

test("neither a gap nor a GPS jump can supply even part of a window", () => {
  for (const bad of [
    [10, 11],
    [100, 1],
    [300, 10],
  ] as Step[]) {
    assert.equal(fastest(1000, [10, 3, 99], bad, [10, 2, 99]), undefined);
    assert.equal(fastest(1000, [10, 3, 100], bad, [10, 2, 99]), 300);
    assert.equal(fastest(1000, [10, 3, 99], bad, [10, 2, 100]), 200);
  }
});

test("a long recording yields even before the first window is complete", () => {
  const work = bestEffort(recording([3, 1, 10000]), 21097.5);
  assert.equal(work.next().done, false);
});
