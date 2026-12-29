import { test } from "node:test";
import assert from "node:assert/strict";
import { weeklyStreak } from "../src/achievements/calendar";

function run(day: number, hour = 0, minute = 0) {
  return { start: new Date(2026, 0, day, hour, minute).getTime() / 1000 };
}
const monday = new Date(2026, 0, 5);
test("empty library and a finished streak", () => {
  assert.deepEqual(weeklyStreak([], monday), {
    current: 0,
    longest: 0,
    covered: false,
  });
  assert.deepEqual(weeklyStreak([run(-10), run(-3)], monday), {
    current: 0,
    longest: 2,
    covered: false,
  });
});
test("Sunday start counts once across midnight, Monday starts another week", () => {
  const sunday = { ...run(4, 23, 59), duration: 600 };
  const runs = [sunday, run(1), run(-3)];
  assert.deepEqual(weeklyStreak(runs, monday), {
    current: 2,
    longest: 2,
    covered: false,
  });
  assert.deepEqual(weeklyStreak([...runs, run(5)], monday), {
    current: 3,
    longest: 3,
    covered: true,
  });
  assert.equal(weeklyStreak(runs, new Date(2026, 0, 11, 23, 59)).current, 2);
  assert.equal(weeklyStreak(runs, new Date(2026, 0, 12)).current, 0);
});
test("late indoor import joins weeks and deleting it restores the gap", () => {
  const runs = [run(5), run(-3), run(-10)];
  const indoor = { ...run(1), indoor: { kind: "treadmill" } };
  const before = weeklyStreak(runs, monday);
  assert.deepEqual(before, { current: 1, longest: 2, covered: true });
  const restored = [...runs, indoor];
  assert.equal(weeklyStreak(restored, monday).current, 4);
  assert.deepEqual(
    weeklyStreak(
      restored.filter((r) => r !== indoor),
      monday,
    ),
    before,
  );
});
test("local Monday boundaries across both Sydney daylight saving changes", () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = "Australia/Sydney";
    for (const month of [3, 9]) {
      const first = new Date(2026, month, 0);
      const last = new Date(2026, month, 6);
      assert.notEqual(first.getTimezoneOffset(), last.getTimezoneOffset());
      const dates = [first, new Date(2026, month, 5, 23, 59), last];
      assert.equal(
        weeklyStreak(
          dates.map((d) => ({ start: d.getTime() / 1000 })),
          last,
        ).current,
        2,
      );
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});
