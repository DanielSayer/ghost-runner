import { test } from "node:test";
import assert from "node:assert/strict";
import { compare } from "../src/engine/alignment";
import { track } from "../src/engine/recording";
import { sample } from "../src/engine/sampling";
import { granular } from "../src/engine/stretch";
import { plannedSections } from "../src/library/splitTiming";
import { decodeRuns } from "../src/library/decodeRuns";
import { bookmark, restore } from "../src/library/replayBookmark";
import {
  allocate,
  defaultPlan,
  checkpoints,
  distances,
  validRecipe,
  evidence,
  onPlanDistance,
  pin,
  Plan,
  targetGhost,
  validPlan,
} from "../src/target/plan";

const even: Plan = { goal: 1380, distance: 5000, strategy: "even" };
function effort(m: number, finishGain = 0.25) {
  return track(
    "Saturday",
    Array.from({ length: 501 }, (_, i) => ({
      lat: 0,
      lon: (m * i) / 500 / 111195,
      t: 1700000000 + i * 3 - Math.max(0, i - 400) * finishGain,
    })),
  );
}
test("23:00 over five kilometres, deliberate edits and recovery", () => {
  assert.deepEqual(allocate(even), Array(5).fill(276));
  for (const first of [
    [280, 280, 280, 280],
    [285, 282, 279, 274],
  ]) {
    const custom = first.reduce(pinAt, even);
    function pinAt(p: Plan, s: number, i: number) {
      return pin(p, i, s);
    }
    assert.deepEqual(allocate(custom), [...first, 260]);
    assert.equal(allocate(pin(custom, 4, 261)), undefined);
    assert.equal(allocate({ ...custom, goal: 1120 }), undefined);
    assert.equal(allocate(pin(custom, 2, 700)), undefined);
    assert.deepEqual(
      allocate(pin(pin(custom, 2, 700), 2, first[2])),
      allocate(custom),
    );
    assert.ok(validPlan(JSON.parse(JSON.stringify(custom))));
    assert.equal(
      validPlan({ ...custom, custom: { weights: [], fixed: [] } }),
      false,
    );
  }
});
test("target defaults respect the same distance limits as saved recipes", () => {
  for (const distance of [0.1, 40, 49, 1000001])
    assert.equal(defaultPlan([{ ...effort(100), distance }]), undefined);
  const plan = defaultPlan([{ ...effort(100), distance: 50 }]);
  assert.ok(validPlan(plan));
  assert.deepEqual(allocate(plan), [plan.goal]);
  assert.equal(validPlan({ ...even, strategy: "course" }), false);
  assert.equal(validPlan(null), false);
  assert.ok(validPlan({ ...even, strategy: "custom" }));
});
test("presets and partial distances land on the goal", () => {
  for (const distance of [200, 2499, 3050, 5000, 10100, 21097]) {
    const p = { ...even, distance, goal: Math.round(distance * 0.277) };
    for (const strategy of ["even", "negative"] as const) {
      const parts = allocate({ ...p, strategy })!;
      assert.equal(parts.length, Math.ceil(distance / 1000));
      assert.equal(
        parts.reduce((a, b) => a + b),
        p.goal,
      );
    }
  }
  assert.deepEqual(
    allocate({ ...even, distance: 2500, goal: 700 }),
    [280, 280, 140],
  );
  const negative = allocate({ ...even, strategy: "negative" })!;
  assert.ok(negative.every((v, i) => !i || v < negative[i - 1]));
});
test("compare the same fractions of complete efforts, exclude GPS gaps", () => {
  const a = effort(4960),
    b = effort(5060, 0.5);
  assert.equal(defaultPlan([a, b])?.distance, 5000);
  b.points = b.points.filter((p, i) => i < 450 || i >= 460);
  const stats = evidence(
    5000,
    [a, b].map((r) => plannedSections(a, r, 5000)),
  );
  assert.equal(stats.count, 1);
  assert.equal(stats.sections[4].times.length, 1);
  assert.equal(stats.sections[4].best, 275);
  assert.equal(stats.sections[1].times.length, 2);
  assert.deepEqual(
    allocate({
      ...even,
      strategy: "course",
      course: stats.weights,
      goal: 1475,
    }),
    [300, 300, 300, 300, 275],
  );
});
test("target replay and analysis use planned distances and real clock, restore without saving a run", () => {
  const a = effort(5040);
  const ghost = targetGhost(a, {
    distance: 5000,
    seconds: [280, 280, 280, 280, 260],
  });
  const you = onPlanDistance(a, 5000);
  const race = compare(you, ghost);
  assert.equal(sample(ghost, "d", 4000).t, 1120);
  assert.equal(race.gap(5000), -95);
  assert.deepEqual(
    granular(you, race.gap).splits.map((s) => Math.round(s.ghost)),
    ghost.target?.seconds,
  );
  assert.equal(Math.round(a.distance), 5040);
  assert.throws(() => decodeRuns(JSON.stringify([ghost])));
  const value = bookmark([a, ghost], 320);
  assert.equal(value.ghost, "target");
  assert.deepEqual(restore([a], value), { pair: [a, ghost], time: 320 });
  assert.equal(restore([], value), undefined);
  assert.equal(
    restore([a], { ...value, recipe: { distance: 5000, seconds: [2] } }),
    undefined,
  );
});
test("GPS drift at the endpoints keeps matched attempts in the plan", () => {
  const runs = [0, 12, -12].map((offset) => {
    const run = effort(5000);
    run.points.forEach((p) => (p.lat += offset / 111195));
    return run;
  });
  const result = evidence(
    5000,
    runs.map((r) => plannedSections(runs[0], r, 5000)),
  );
  assert.equal(result.count, 3);
  assert.equal(result.sections[4].times.length, 3);
  assert.equal(result.sections[4].bestStart, 1200);
});
test("tiny GPS tails fold into the last split for planning and replay", () => {
  for (const distance of [1001, 3001, 7002, 10001, 10049]) {
    const a = effort(distance);
    const p = { ...even, distance, goal: Math.round(distance * 0.276) };
    const seconds = allocate(p)!;
    assert.equal(seconds.length, Math.floor(distance / 1000));
    assert.ok(validPlan(p));
    assert.ok(validRecipe({ distance, seconds }));
    const ghost = targetGhost(a, { distance, seconds });
    assert.equal(ghost.points.at(-1)?.d, distance);
    const you = onPlanDistance(a, distance);
    const race = compare(you, ghost);
    assert.deepEqual(
      granular(you, race.gap, 1000, race.analysisKnots(), true).splits.map(
        (s) => Math.round(s.ghost),
      ),
      seconds,
    );
  }
  assert.equal(distances([effort(10060)]).suggested, 10000);
  assert.equal(distances([effort(21120)]).suggested, 21098);
  assert.equal(distances([effort(4900)]).gps, 4900);
  assert.ok(allocate(defaultPlan([{ ...effort(1050), duration: 1 }])!));
});
test("progressive checkpoints, changing the goal and releasing fixed splits", () => {
  let p = even;
  for (const [i, s] of [285, 282, 279, 274].entries()) p = pin(p, i, s);
  assert.deepEqual(checkpoints(allocate(p)!), [285, 567, 846, 1120, 1380]);
  const conflict = pin(p, 4, 270);
  assert.equal(allocate(conflict), undefined);
  assert.deepEqual(
    allocate({ ...conflict, goal: 1390 }),
    [285, 282, 279, 274, 270],
  );
  assert.deepEqual(allocate(pin(conflict, 0, null)), [275, 282, 279, 274, 270]);
});
