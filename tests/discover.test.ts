import { coverage, index } from "../src/segments/routeIndex";
import { gaussianNoise } from "./gaussianNoise";
import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import { compare, compatibleDistances } from "../src/engine/alignment";
import type { Fix, Run } from "../src/engine/recording";
import { clipEffort } from "../src/engine/effort";
import { defaults, units } from "../src/settings/preferences";
import { mergeResults, recordMatches } from "../src/segments/catalog";
import { duplicate, resolveSaved, scan } from "../src/segments/discover";
import { definition, isLoop, Segment, windows } from "../src/segments/model";
import { courses } from "../src/library/catalog";

function collect(runs: Run[], saved: Segment[] = []) {
  const automatic = drain(scan(runs));
  if (!saved.length) return automatic;
  const cache = recordMatches(
    undefined,
    saved,
    drain(resolveSaved(runs, saved)),
  );
  return mergeResults(saved, cache, automatic, units(defaults));
}
function drain<T>(work: Generator<void, T>) {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
test("the effort picker follows replay at the floating-point distance boundary", () => {
  assert.equal(compatibleDistances(90.009, 100.01), false);
  assert.equal(compatibleDistances(100, 90), true);
});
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
  assert.deepEqual(again[0].route, { ...saved, source: route.source });
  assert.equal(again[0].route.source, route.source);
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
    results.map(({ route }) => [route.name, route.from, route.to]),
    [
      ["Hill", 20, 250],
      ["First km", 0, 1000],
      ["5.00 km route", 0, a.distance],
    ],
  );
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
  assert.deepEqual(
    new Set(results[0].efforts.map((e) => e.source)),
    new Set([a, b]),
  );
  assert.equal(results[0].efforts.length, 2);
  assert.ok(Math.abs(results[0].route.to - results[0].route.from - 1000) < 40);
});

type XY = [number, number];
// One fix a second with slowly wandering error, like a real watch.
function watch(
  path: XY[],
  { noise = 0, seed = 1 }: { noise?: number; seed?: number } = {},
) {
  const rho = 0.97,
    gauss = gaussianNoise(seed * 7919, noise);

  const fixes: Fix[] = [];
  const fresh = Math.sqrt(1 - rho * rho);
  let ex = gauss(),
    ey = gauss(),
    ahead = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1],
      [bx, by] = path[i],
      length = Math.hypot(bx - ax, by - ay);
    for (; ahead < length; ahead += 3.3) {
      const f = ahead / length;
      fixes.push({
        lat: 51 + (ay + f * (by - ay) + ey) / 111195,
        lon:
          (ax + f * (bx - ax) + ex) / (111195 * Math.cos((51 * Math.PI) / 180)),
        t: seed * 86400 + fixes.length,
      });
      ex = rho * ex + fresh * gauss();
      ey = rho * ey + fresh * gauss();
    }
    ahead -= length;
  }
  return track("Watch " + seed, fixes);
}
// Anticlockwise laps of a given length from the lowest point at the origin.
function ring(length: number, laps: number): XY[] {
  const r = length / (2 * Math.PI);
  return Array.from({ length: laps * 72 + 1 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 72;
    return [r * Math.sin(a), r * (1 - Math.cos(a))];
  });
}
const session = (laps: number): XY[] => [
  [-1000, 0],
  ...ring(400, laps),
  [1000, 0],
];
const winding: XY[] = Array.from({ length: 221 }, (_, i) => [
  i * 20,
  150 * Math.sin(i / 12),
]);
const span = (r: { route: { from: number; to: number } }) =>
  r.route.to - r.route.from;

test("correlated GPS noise never turns 400 m laps into longer circuits", () => {
  for (const noise of [2, 3, 4])
    for (const laps of [5, 8, 10])
      for (let seed = 1; seed <= 8; seed++) {
        const loops = collect([
          watch(session(laps), { noise, seed: seed + laps * 100 }),
        ]).filter((r) => isLoop(r.route));
        const what = `noise ${noise} laps ${laps} seed ${seed}`;
        assert.equal(loops.length, 1, what);
        assert.equal(loops[0].efforts.length, laps, what);
        assert.ok(Math.abs(span(loops[0]) - 420) < 50, what);
      }
});
test("a circuit keeps both the shared way there and the way home", () => {
  for (let seed = 1; seed <= 5; seed++) {
    const runs = [5, 8, 8, 10].map((laps, i) =>
      watch(session(laps), { noise: 2.5, seed: seed * 10 + i }),
    );
    const results = collect(runs);
    const loops = results.filter((r) => isLoop(r.route)),
      paths = results.filter((r) => !isLoop(r.route));
    assert.deepEqual(
      loops.map((r) => r.efforts.length),
      [31],
    );
    assert.equal(paths.length, 2, paths.map((r) => r.route.name).join());
    for (const r of paths) {
      assert.ok(Math.abs(span(r) - 1030) < 90, r.route.name);
      assert.equal(new Set(r.efforts.map((e) => e.source)).size, 4);
    }
    const [out, home] = paths.sort((a, b) => a.route.from - b.route.from);
    assert.match(out.route.name, /start/);
    assert.match(home.route.name, /finish/);
    assert.ok(out.route.from < 40);
    assert.ok(home.route.source.distance - home.route.to < 40);
  }
});
test("a separate circuit twice as long is not mistaken for two laps", () => {
  const run = watch([[-600, 0], ...ring(400, 5), ...ring(800, 3), [600, 0]], {
    noise: 1.5,
  });
  const loops = collect([run])
    .filter((r) => isLoop(r.route))
    .sort((a, b) => span(a) - span(b));
  assert.deepEqual(
    loops.map((r) => [Math.round(span(r) / 400), r.efforts.length]),
    [
      [1, 5],
      [2, 3],
    ],
  );
});
test("a noisy 5 km stays whole inside a longer run with a jittery stop", () => {
  for (const jitter of [0, 5, 20, 40])
    for (let seed = 1; seed <= 4; seed++) {
      const [x, y] = winding[110];
      const stop = Array.from({ length: jitter }, (_, i): XY => [
        x + (i % 2 ? 4 : -4),
        y + (i % 3 ? 3 : -3),
      ]);
      const five = watch(winding, { noise: 2, seed });
      const longer = watch(
        [
          [-900, -900],
          ...winding.slice(0, 111),
          ...stop,
          ...winding.slice(111),
          [4600, -1200],
        ],
        { noise: 2, seed: seed + 50 },
      );
      const results = collect([five, longer]);
      const what = `jitter ${jitter} seed ${seed}`;
      assert.equal(results.length, 1, what);
      assert.ok(span(results[0]) > five.distance - 130, what);
      assert.equal(results[0].efforts.length, 2, what);
    }
});
test("discovery yields cooperatively across repeat visits with few suggestions", () => {
  function work(count: number) {
    const runs = Array.from({ length: count }, (_, i) =>
      watch(session(5 + (i % 4)), { noise: 2, seed: i + 1 }),
    );
    const it = scan(runs);
    let steps = 0;
    for (;;) {
      const step = it.next();
      if (step.done) return { steps, results: step.value };
      steps++;
    }
  }
  const few = work(8),
    many = work(32);
  assert.ok(few.steps >= 8 && many.steps >= 32);
  assert.ok(many.steps < few.steps * 5, `${few.steps} to ${many.steps}`);
  assert.equal(many.results.length, 3);
  assert.equal(many.results[0].efforts.length, 8 * (5 + 6 + 7 + 8));
});
test("saved segments resolve alone and hide their automatic twins", () => {
  const runs = [
    watch(session(5), { noise: 2, seed: 1 }),
    watch(session(8), { noise: 2, seed: 2 }),
  ];
  const auto = collect(runs);
  const { route } = auto.find((r) => isLoop(r.route))!;
  const lap = route.to - route.from;
  // The same circuit from another gate still counts as saved.
  const mine = definition(
    route.source,
    { from: route.from + lap / 4, to: route.to + lap / 4 },
    "Park",
  );
  const work = resolveSaved(runs, [
    mine,
    { ...mine, sourceId: "deleted", name: "Gone" },
  ]);
  const resolved = drain(work);
  assert.deepEqual(
    resolved.map((r) => r.route.name),
    ["Park"],
  );
  const left = auto.filter((r) => !duplicate(r.route, resolved));
  assert.equal(left.length, auto.length - 1);
  assert.ok(left.every((r) => !isLoop(r.route)));
});

test("coverage skips disjoint tracks and keeps neighbouring grid cells", () => {
  const a = index(synthetic(200, 1, (i) => [i * 5, 0]));
  let visits = 0;
  const counted = {
    ...a,
    visits(p: Parameters<typeof a.visits>[0]) {
      visits++;
      return a.visits(p);
    },
  };
  const whole = { from: 0, to: a.run.distance };
  for (let day = 2; day < 32; day++) {
    const far = index(synthetic(200, day, (i) => [i * 5, day * 1000]));
    assert.equal(coverage(far, counted, whole).share, 0);
  }
  assert.equal(visits, 0);
  const adjacent = index(synthetic(200, 32, (i) => [i * 5, -5]));
  assert.equal(coverage(adjacent, counted, whole).share, 1);
  assert.ok(visits > 0);
});
