// Synthetic route-matching regressions (PHASE-1-REFINEMENT §2). Shapes are
// generated around a made-up equatorial origin; no real runs or places.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compare } from "../src/engine/alignment";
import { track } from "../src/engine/recording";
import type { Fix, Run } from "../src/engine/recording";

type XY = [number, number];
const M = 111195;

// Walk a polyline (metres east/north) at constant pace, emitting a fix every `step` m.
function route(
  name: string,
  path: XY[],
  o: {
    pace?: number; // s per metre
    step?: number;
    shift?: XY; // constant GPS offset
    jitter?: number; // deterministic wobble amplitude, m
    keep?: (d: number) => boolean; // drop fixes where false
  } = {},
): Run {
  const { pace = 0.3, step = 5, shift = [0, 0], jitter = 0 } = o;
  const keep = o.keep ?? (() => true);
  const out: Fix[] = [];
  let d = 0;
  const push = (x: number, y: number, last = false) => {
    if (!last && out.length && !keep(d)) return;
    const w = jitter * Math.sin(d / 37);
    out.push({
      lat: (y + shift[1] + w) / M,
      lon: (x + shift[0] - w) / M,
      t: 1_000_000 + d * pace,
    });
  };
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i],
      [bx, by] = path[i + 1],
      len = Math.hypot(bx - ax, by - ay),
      n = Math.max(1, Math.round(len / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const f = k / n;
      if (k) d += len / n;
      push(
        ax + f * (bx - ax),
        ay + f * (by - ay),
        i === path.length - 2 && k === n,
      );
    }
  }
  return track(name, out);
}

const square = (side: number, laps = 1, start: XY = [0, 0]): XY[] => {
  const c: XY[] = [
    [0, 0],
    [side, 0],
    [side, side],
    [0, side],
  ];
  const s = c.findIndex(([x, y]) => x === start[0] && y === start[1]);
  const ring = [...c.slice(s), ...c.slice(0, s)];
  return [...Array.from({ length: laps }, () => ring).flat(), ring[0]];
};

function accepted(you: Run, ghost: Run) {
  const race = compare(you, ghost);
  assert.ok(race.matches, `expected match, got: ${race.reason}`);
  assert.equal(race.reason, undefined);
  return race;
}
function rejected(you: Run, ghost: Run) {
  const race = compare(you, ghost);
  assert.equal(race.matches, false);
  assert.equal(typeof race.reason, "string");
  assert.ok(race.reason!.trim().length > 0);
  // Rejection must not depend on argument order.
  const back = compare(ghost, you);
  assert.equal(back.matches, false);
  assert.equal(typeof back.reason, "string");
  return race;
}
// you 0.30 s/m, ghost 0.31 s/m => ghost trails by d/100 seconds at every point.
function trailsLinearly(race: ReturnType<typeof compare>, you: Run, tol = 2) {
  for (const f of [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1]) {
    const d = f * you.distance;
    assert.ok(
      Math.abs(race.gap(d) - d / 100) < tol,
      `gap at ${Math.round(d)} m was ${race.gap(d).toFixed(1)}, want ${(d / 100).toFixed(1)}`,
    );
  }
}

// --- repeated laps -------------------------------------------------------

test("repeated laps: same lap count matches and keeps each lap separate", () => {
  const you = route("you", square(250, 4));
  const ghost = route("ghost", square(250, 4), { pace: 0.31, jitter: 4 });
  trailsLinearly(accepted(you, ghost), you);
});

test("repeated laps: a fixed lead stays on the same lap, not one lap back", () => {
  const you = route("you", square(200, 5));
  const ghost = route("ghost", square(200, 5), { pace: 0.33 });
  const race = accepted(you, ghost);
  // After 3 laps ghost is 0.03 * 2400 = 72 s back; a lap-confused alignment would go negative.
  const d = 3 * 800 + 100;
  assert.ok(Math.abs(race.gap(d) - d * 0.03) < 3);
  assert.ok(race.ghostDistance(d) > 3 * 800);
});

test("repeated laps: different lap counts are rejected with a reason", () => {
  rejected(route("three", square(250, 3)), route("four", square(250, 4)));
});

// --- out and back --------------------------------------------------------

const outBack: XY[] = [
  [0, 0],
  [1200, 0],
  [1200, 30],
  [0, 30],
];

test("out and back: return leg aligns to return leg", () => {
  const you = route("you", outBack);
  const ghost = route("ghost", outBack, { pace: 0.31, jitter: 3 });
  const race = accepted(you, ghost);
  trailsLinearly(race, you);
  const d = you.distance * 0.75; // on the way home
  assert.ok(race.ghostDistance(d) > ghost.distance / 2);
});

test("out and back on one line: returning over the same street still aligns", () => {
  const line: XY[] = [
    [0, 0],
    [1500, 0],
    [0, 0],
  ];
  const you = route("you", line);
  const race = accepted(you, route("ghost", line, { pace: 0.31 }));
  trailsLinearly(race, you);
});

test("out and back vs one-way run of equal length is rejected", () => {
  const oneWay: XY[] = [
    [0, 0],
    [2430, 0],
  ];
  rejected(route("there and back", outBack), route("one way", oneWay));
});

test("out and back vs different turnaround is rejected", () => {
  const short: XY[] = [
    [0, 0],
    [800, 0],
    [800, 430],
    [0, 430],
    [0, 30],
  ];
  rejected(route("long spur", outBack), route("short spur", short));
});

// --- offsets -------------------------------------------------------------

test("small GPS offset of the whole track still matches", () => {
  const you = route("you", square(300, 2));
  const ghost = route("ghost", square(300, 2), { pace: 0.31, shift: [12, -9] });
  // A 15 m shift moves along-track alignment by up to ~15 m * 0.31 s/m.
  trailsLinearly(accepted(you, ghost), you, 6);
});

test("start a few metres apart on the same course still matches", () => {
  const path = square(300, 2);
  const late: XY[] = [[15, 0], ...path.slice(1)];
  accepted(route("you", path), route("ghost", late));
});

test("same loop started at a different corner is rejected until partial alignment", () => {
  rejected(
    route("corner a", square(300, 2)),
    route("corner c", square(300, 2, [300, 300])),
  );
});

test("same loop started part way along a side is rejected", () => {
  const p = square(300, 2);
  const shifted: XY[] = [[120, 0], ...p.slice(1), [120, 0]];
  rejected(route("you", p), route("ghost", shifted));
});

test("whole course displaced far away is rejected", () => {
  rejected(
    route("here", square(300, 2)),
    route("there", square(300, 2), { shift: [5000, 5000] }),
  );
});

// --- distinct courses ----------------------------------------------------

test("same loop run in the opposite direction is rejected", () => {
  const p = square(400);
  rejected(route("clockwise", p), route("anticlockwise", [...p].reverse()));
});

test("different loop with same start, finish and distance is rejected", () => {
  const rect: XY[] = [
    [0, 0],
    [600, 0],
    [600, 200],
    [0, 200],
    [0, 0],
  ];
  rejected(route("square", square(400)), route("rectangle", rect));
});

test("detour on part of the course is rejected", () => {
  const p: XY[] = [
    [0, 0],
    [2000, 0],
  ];
  const detour: XY[] = [
    [0, 0],
    [700, 0],
    [700, 250],
    [1300, 250],
    [1300, 0],
    [2000, 0],
  ];
  rejected(route("direct", p), route("detour", detour));
});

test("identical course matches itself with zero gap", () => {
  const you = route("you", square(350, 3), { jitter: 2 });
  const race = accepted(you, you);
  for (const f of [0, 0.3, 0.7, 1])
    assert.ok(Math.abs(race.gap(f * you.distance)) < 0.5);
});

// --- sparse and dropped samples ------------------------------------------

test("sparse sampling (one fix per ~40 m) still matches", () => {
  const you = route("you", square(250, 3));
  const ghost = route("ghost", square(250, 3), { pace: 0.31, step: 40 });
  trailsLinearly(accepted(you, ghost), you, 3);
});

test("short dropout on a straight still matches", () => {
  const you = route("you", square(400, 2));
  const ghost = route("ghost", square(400, 2), {
    pace: 0.31,
    keep: (d) => d < 500 || d > 700,
  });
  trailsLinearly(accepted(you, ghost), you, 3);
});

test("short dropout cutting a corner still matches", () => {
  const you = route("you", square(400, 2));
  const ghost = route("ghost", square(400, 2), {
    pace: 0.31,
    keep: (d) => d < 1160 || d > 1240,
  });
  trailsLinearly(accepted(you, ghost), you, 4);
});

test("scattered single drops across the run still match", () => {
  const you = route("you", outBack);
  const ghost = route("ghost", outBack, {
    pace: 0.31,
    keep: (d) => Math.round(d / 5) % 7 !== 3,
  });
  trailsLinearly(accepted(you, ghost), you);
});

test("long dropout that cuts across the course is rejected", () => {
  const p = square(400, 2);
  // Loses a whole lap's worth of corners: straight chord replaces ~half the course.
  rejected(
    route("full", p),
    route("gappy", p, { keep: (d) => d < 400 || d > 1400 }),
  );
});

test("dropout skipping the second half of a loop is rejected", () => {
  const p = square(500);
  rejected(route("full", p), route("half", p, { keep: (d) => d < 1000 }));
});
