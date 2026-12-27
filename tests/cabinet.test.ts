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

function awards(distance: number, duration: number) {
  const run: Run = {
    name: "Synthetic",
    start: 0,
    distance,
    duration,
    points: [
      { lat: 0, lon: 0, d: 0, t: 0 },
      ...(distance > 1000 ? [{ lat: 0, lon: 0.009, d: 1000, t: 330 }] : []),
      { lat: 0, lon: distance / 111195, d: distance, t: duration },
    ],
  };
  const earned = new Set<string>();
  pacing()(run, 1, (goal, value = true) => {
    if (value) earned.add(goal);
  });
  return earned;
}

test("split comparisons require two full kilometres", () => {
  for (const distance of [800, 1000, 1999]) {
    const medals = awards(distance, distance > 1000 ? 620 : 300);
    assert.equal(medals.has("Seeing Double"), false);
    assert.equal(medals.has("Empty the Tank"), false);
  }
  assert.ok(awards(2000, 630).has("Empty the Tank"));
  assert.ok(awards(2000, 660).has("Seeing Double"));
});

test("opening time medals use the unrounded threshold", () => {
  assert.ok(awards(5000, 1499.9).has("The Twenty-Five Club"));
  assert.equal(awards(5000, 1500).has("The Twenty-Five Club"), false);
});
