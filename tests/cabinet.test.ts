import assert from "node:assert/strict";
import { test } from "node:test";
import { pacing } from "../src/achievements/pacing";
import { readProfile } from "../src/achievements/profile";
import type { Run } from "../src/engine/recording";

test("cabinet accepts leap day and rejects malformed stored birthdays", () => {
  assert.deepEqual(readProfile(null), { pins: [] });
  const profile = { pins: ["It Begins"], birthday: "2-29" };
  assert.deepEqual(readProfile(JSON.stringify(profile)), profile);
  for (const birthday of [123, null, "2-30", "13-1", "1-0", "31/12"])
    assert.throws(() => readProfile(JSON.stringify({ ...profile, birthday })));
});

function recording(...legs: [metres: number, seconds: number][]): Run {
  const points = [{ lat: 0, lon: 0, d: 0, t: 0 }];
  let distance = 0,
    duration = 0;
  for (const [length, time] of legs) {
    const steps = Math.ceil(length / 10);
    for (let i = 1; i <= steps; i++) {
      const d = distance + length * (i / steps);
      points.push({
        lat: 0,
        lon: d / 111195,
        d,
        t: duration + time * (i / steps),
      });
    }
    distance += length;
    duration += time;
  }
  return { name: "Synthetic", start: 0, distance, duration, points };
}

function awards(run: Run) {
  const earned = new Set<string>();
  const work = pacing()(run, 1, (goal, value = true) => {
    if (value) earned.add(goal);
  });
  while (!work.next().done) continue;
  return earned;
}

test("split comparisons require two full kilometres", () => {
  for (const distance of [800, 1000, 1999]) {
    const medals = awards(recording([distance, distance > 1000 ? 620 : 300]));
    assert.equal(medals.has("Seeing Double"), false);
    assert.equal(medals.has("Empty the Tank"), false);
  }
  assert.ok(awards(recording([1000, 330], [1000, 300])).has("Empty the Tank"));
  assert.ok(awards(recording([2000, 660])).has("Seeing Double"));
});

test("best effort medals use the unrounded threshold", () => {
  assert.ok(awards(recording([5000, 1499.9])).has("The Twenty-Five Club"));
  assert.equal(
    awards(recording([5000, 1500])).has("The Twenty-Five Club"),
    false,
  );
});

test("interpolation noise cannot turn even 5:00/km pacing into a sub-25 medal", () => {
  const medals = awards(recording([10000, 3000]));
  assert.equal(medals.has("The Twenty-Five Club"), false);
});

test("a fast middle effort earns speed medals while pacing keeps the original boundaries", () => {
  const medals = awards(recording([2500, 1200], [5000, 1190], [2500, 1200]));
  assert.ok(medals.has("Breaking Twenty"));
  assert.ok(medals.has("Beat the Hour"));
  assert.equal(medals.has("Perfectly Balanced"), false);
  assert.equal(medals.has("Negative Split"), false);
  const fasterFinish = awards(recording([5000, 1700], [5000, 1190]));
  assert.ok(fasterFinish.has("Perfectly Balanced"));
  assert.ok(fasterFinish.has("Negative Split"));
});

test("longer speed medals can exclude a slow warm-up", () => {
  const medals = awards(recording([5000, 2800], [42195, 14300]));
  assert.ok(medals.has("Beat the Hour"));
  assert.ok(medals.has("Double Trouble"));
  assert.ok(medals.has("The Four Hour Club"));
});

test("a missing section cannot earn a speed medal", () => {
  const run = recording([5000, 1100]);
  run.points.splice(250, 10);
  assert.equal(awards(run).has("Breaking Thirty"), false);
});
