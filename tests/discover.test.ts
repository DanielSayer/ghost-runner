import { test } from "node:test";
import assert from "node:assert/strict";
import { track, compare, Run } from "../src/engine/race";
import { clipEffort } from "../src/engine/effort";
import { scan } from "../src/segments/discover";
import { definition, isLoop, Segment, windows } from "../src/segments/model";
import { courses } from "../src/library/catalog";

function collect(runs: Run[], saved: Segment[] = []) {
  const work = scan(runs, saved);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
function synthetic(
  count: number,
  day: number,
  at: (i: number) => number[],
  noise = 0,
) {
  return track(
    "Visit " + day,
    Array.from({ length: count + 1 }, (_, i) => {
      const [x, y] = at(i);
      return {
        lat: (y + Math.sin(i * 1.3) * noise) / 111195,
        lon: (x + Math.cos(i * 0.3) * noise) / 111195,
        t: day * 86400 + i * 2,
        hr: 145,
      };
    }),
  );
}
function park(laps: number, day: number, noise = 0) {
  return synthetic(
    400 + laps * 80,
    day,
    (i) => {
      if (i < 200) return [1000 - i * 5, 0];
      if (i > 200 + laps * 80) return [(i - 200 - laps * 80) * 5, 0];
      const theta = ((i - 200) * Math.PI) / 40,
        r = 400 / (2 * Math.PI);
      return [r * (Math.cos(theta) - 1), r * Math.sin(theta)];
    },
    noise,
  );
}
test("discover one shared circuit, 23 efforts and race five consecutive laps across visits", () => {
  const runs = [park(5, 1), park(8, 2), park(10, 3)];
  const results = collect(runs);
  const loops = results.filter((r) => isLoop(r.route));
  assert.equal(loops.length, 1);
  const { route, efforts } = loops[0];
  assert.ok(Math.abs(route.to - route.from - 400) < 3);
  assert.equal(efforts.length, 23);
  const five = windows(efforts, 5);
  assert.equal(five.length, 11);
  assert.ok(
    compare(
      clipEffort(five[0], "Wednesday"),
      clipEffort(five.at(-1)!, "Monday"),
    ).matches,
  );
  assert.equal(courses(runs).length, 3);
});
test("noisy circuits are deduplicated and a saved discovery stays anchored", () => {
  const runs = [park(5, 1, 1), park(8, 2, 1.5)];
  const loops = collect(runs).filter((r) => isLoop(r.route));
  assert.equal(loops.length, 1);
  assert.equal(loops[0].efforts.length, 13);
  const route = loops[0].route;
  const saved = definition(route.source, route, "Park");
  const again = collect(runs, [saved]).filter((r) => isLoop(r.route));
  assert.equal(again.length, 1);
  assert.equal(again[0].route.name, "Park");
});
test("a whole 5 km and nested manual segments coexist in a longer run", () => {
  const a = synthetic(1000, 3, (i) => [i * 5, 0]);
  const b = synthetic(2400, 5, (i) => [i * 5 - 1000, 0]);
  const results = collect(
    [b, a],
    [
      definition(a, { from: 20, to: 250 }, "Hill"),
      definition(a, { from: 0, to: 1000 }, "First km"),
    ],
  );
  assert.equal(results.length, 3);
  assert.deepEqual(
    results.map((r) => r.efforts.length),
    [2, 2, 2],
  );
  assert.ok(Math.abs(results[2].efforts[0].start - 400) < 0.01);
});
test("unrelated runs have only a middle stretch in common, opposite direction excluded", () => {
  const a = synthetic(400, 1, (i) => [i * 5, 0]);
  const b = synthetic(400, 2, (i) => [
    Math.max(500, Math.min(1500, i * 5)),
    Math.max(0, 500 - i * 5, i * 5 - 1500),
  ]);
  const reverse = synthetic(400, 3, (i) => [2000 - i * 5, 0]);
  const results = collect([a, b, reverse]);
  assert.equal(results.length, 1);
  assert.equal(results[0].efforts.length, 2);
  assert.ok(Math.abs(results[0].route.to - results[0].route.from - 1000) < 40);
});
