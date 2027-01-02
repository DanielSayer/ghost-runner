import { test } from "node:test";
import assert from "node:assert/strict";
import { syntheticLoops } from "../scripts/syntheticLoops";
import { compare, routeMismatch } from "../src/engine/alignment";
import { projectNear, type Coordinate } from "../src/engine/geometry";
import type { Run } from "../src/engine/recording";
import { sample } from "../src/engine/sampling";

// The matching rules without any shortcut. Shortcuts must never change them.
function scanRange(
  p: Coordinate,
  expected: number,
  run: Run,
  from: number,
  to: number,
) {
  const pts = run.points;
  let score = Infinity,
    best = { d: expected, error: Infinity };
  const first = Math.max(
    0,
    Math.min(pts.length - 2, pts.filter((q) => q.d < from).length - 1),
  );
  for (let i = first; i < pts.length - 1 && pts[i].d <= to; i++) {
    const a = pts[i],
      b = pts[i + 1],
      scale = 111195 * Math.cos((a.lat * Math.PI) / 180);
    const [vx, wx] = [b, p].map((q) => (q.lon - a.lon) * scale);
    const [vy, wy] = [b, p].map((q) => (q.lat - a.lat) * 111195);
    const f = Math.max(
      0,
      Math.min(1, (vx * wx + vy * wy) / (vx * vx + vy * vy || 1)),
    );
    const d = a.d + f * (b.d - a.d),
      error = Math.hypot(wx - vx * f, wy - vy * f);
    const cost = error + Math.abs(d - expected) * 0.12;
    if (cost < score) {
      score = cost;
      best = { d, error };
    }
  }
  return best;
}
function fullVerdict(you: Run, ghost: Run) {
  const longest = Math.max(you.distance, ghost.distance);
  const n = Math.min(2000, Math.max(50, Math.ceil(longest / 10)));
  const window = (run: Run) => Math.min(150, run.distance * 0.05);
  let last = 0,
    bad = 0,
    streak = 0,
    worst = 0;
  for (let i = 0; i <= n; i++) {
    const level = (i / n) * ghost.distance,
      reach = window(ghost);
    const expected = Math.max(
      level - reach,
      Math.min(level + reach, i ? last + ghost.distance / n : 0),
    );
    const match = scanRange(
      sample(you, "d", (i / n) * you.distance),
      expected,
      ghost,
      level - reach,
      level + reach,
    );
    const progress = (i / n) * you.distance;
    const reverse = scanRange(
      sample(ghost, "d", level),
      progress,
      you,
      progress - window(you),
      progress + window(you),
    );
    streak = Math.max(match.error, reverse.error) > 35 ? streak + 1 : 0;
    if (streak) bad++;
    worst = Math.max(worst, streak);
    last = i ? Math.max(last, match.d) : 0;
  }
  return bad / n < 0.05 && (worst / n) * longest <= 100;
}

// Every third fix keeps the unoptimised scan quick.
const thin = (run: Run): Run => ({
  ...run,
  points: run.points.filter((_, i) => i % 3 === 0 || i === 1439),
});
const shifted = (run: Run, metres: number, from = 0.2, to = 0.4): Run => ({
  ...run,
  points: run.points.map((p) => ({
    ...p,
    lat:
      p.lat +
      (p.d > from * run.distance && p.d < to * run.distance
        ? metres / 111195
        : 0),
  })),
});

for (const kind of ["clean", "street"] as const)
  test(`route verdicts on ${kind} loops follow the full matching rules`, () => {
    const [a, b] = syntheticLoops(2, kind).map(thin);
    const reversed = {
      ...b,
      points: b.points
        .map((p) => ({ ...p, t: b.duration - p.t, d: b.distance - p.d }))
        .reverse(),
    };
    const cases = [
      b,
      reversed,
      ...[15, 25, 34, 36, 45, 70].map((m) => shifted(b, m)),
      // Short misses stay within the allowance.
      ...[0.21, 0.22, 0.24].map((to) => shifted(b, 60, 0.2, to)),
      { ...b, points: b.points.filter((_, i) => i < 100 || i > 118) },
    ];
    const verdicts = cases.flatMap((other) =>
      [
        [a, other],
        [other, a],
      ].map(([you, ghost]) => {
        const matches = fullVerdict(you, ghost);
        assert.equal(!routeMismatch(you, ghost), matches);
        assert.equal(routeMismatch(you, ghost), compare(you, ghost).reason);
        return matches;
      }),
    );
    assert.ok(verdicts.includes(true) && verdicts.includes(false));
  });

test("session coverage still rejects an overlapping route", () => {
  const [a, b] = syntheticLoops(2, "street");
  const late = { ...b, duration: b.duration + 31 };
  assert.match(routeMismatch(a, late)!, /missing GPS coverage/);
});

test("projection finds the same point as scanning its whole window", () => {
  const [a, b] = syntheticLoops(2, "street").map(thin);
  for (let i = 0; i < a.points.length; i += 7)
    for (const [lead, back, on] of [
      [0, 150, 150],
      [120, 150, 150],
      [-400, 20, 300],
      [90, 30, -10],
    ]) {
      const p = a.points[i],
        expected = p.d + lead;
      const near = projectNear(p, expected, b, expected - back, expected + on),
        full = scanRange(p, expected, b, expected - back, expected + on);
      for (const key of ["d", "error"] as const)
        assert.ok(
          near[key] === full[key] || Math.abs(near[key] - full[key]) < 1e-6,
        );
    }
});
