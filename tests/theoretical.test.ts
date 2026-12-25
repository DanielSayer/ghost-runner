import { test } from "node:test";
import assert from "node:assert/strict";
import type { Run } from "../src/engine/recording";
import { compare } from "../src/engine/alignment";
import { sample } from "../src/engine/sampling";
import { track } from "../src/engine/recording";
import {
  bestSections,
  courseReference,
  theoreticalBest,
  sectionClocks,
} from "../src/library/theoretical";
import { bookmark, restore } from "../src/library/replayBookmark";
import { identity } from "../src/engine/recording";
import { decodeRuns } from "../src/library/decodeRuns";
import { recordedSplits } from "../src/library/splitTiming";
import { statistics } from "../src/library/history";

// Invented equatorial line; one fix per 10m, recorded every 2–5s.
function attempt(
  day: number,
  first = 300,
  second = 400,
  finish = 100,
  scale = 1,
) {
  return track(
    `Synthetic ${day}`,
    Array.from({ length: 251 }, (_, i) => {
      const d = i * 10;
      const t =
        d <= 1000
          ? (d * first) / 1000
          : d <= 2000
            ? first + ((d - 1000) * second) / 1000
            : first + second + ((d - 2000) * finish) / 500;
      return {
        lat: 0,
        lon: (d * scale) / 111195,
        t: 1600000000 + day * 86400 + t,
      };
    }),
  );
}
const near = (a: number, b: number, tolerance = 1e-5) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
const ghostOf = (runs: Run[]) => {
  const ghost = theoreticalBest(runs).ghost;
  assert.ok(ghost);
  return ghost;
};
test("combines aligned fastest sections and partial finish, without affecting real statistics", () => {
  const a = attempt(0),
    b = attempt(1, 400, 300, 90),
    runs = [b, a];
  const before = statistics(runs),
    ghost = ghostOf(runs);
  near(ghost.duration, 690);
  assert.deepEqual(
    ghost.composite!.sections.map((s) => s.run),
    [a, b, b],
  );
  near(ghost.composite!.sections.at(-1)!.to, a.distance);
  assert.equal(statistics(runs).best, before.best);
  assert.equal(statistics(runs).average, before.average);
  assert.deepEqual(statistics(runs).chronological, before.chronological);
  assert.equal(runs.length, 2);
  assert.ok(
    ghost.points.every(
      (p, i) =>
        !i || (p.t > ghost.points[i - 1].t && p.d >= ghost.points[i - 1].d),
    ),
  );
  near(compare(a, ghost).gap(a.distance), ghost.duration - a.duration);
  assert.throws(() => decodeRuns(JSON.stringify([ghost])));
});
test("preserves variable pacing and an observed stationary pause rather than averaging the section", () => {
  const base = attempt(0, 300, 300);
  const points = base.points.flatMap((p, i) =>
    i < 50
      ? [p]
      : i === 50
        ? [p, { ...p, t: p.t + 5 }]
        : [{ ...p, t: p.t + 5 }],
  );
  const paused = { ...base, points, duration: base.duration + 5 };
  const ghost = ghostOf([paused, attempt(1, 500, 500, 200)]);
  near(sample(ghost, "t", 152).d, 500);
  near(sample(ghost, "t", 154).d, 500);
  near(ghost.duration, paused.duration);
});
test("different GPS distances use the same geographic boundaries and consistent replay mapping", () => {
  const a = attempt(0),
    b = attempt(1, 400, 250, 90, 1.005);
  const ghost = ghostOf([a, b]),
    race = compare(b, ghost);
  const alignment = compare(a, b);
  for (const d of [100, 999, 1500, 2200]) {
    near(race.ghostDistance(alignment.ghostDistance(d)), d, 0.001);
    near(race.courseDistance(d), alignment.ghostDistance(d));
  }
  const sections = ghost.composite!.sections;
  near(
    ghost.duration,
    sections.reduce((n, s) => n + s.seconds, 0),
  );
  near(
    sample(ghost, "d", 1500).t - sample(ghost, "d", 1000).t,
    sample(b, "d", alignment.ghostDistance(1500)).t -
      sample(b, "d", alignment.ghostDistance(1000)).t,
    0.01,
  );
});
test("tiny final remainder folds into final kilometre exactly as Best splits", () => {
  const a = attempt(0),
    b = attempt(1, 400, 250);
  const trim = (r: Run) => ({
    ...r,
    points: r.points.slice(0, 204),
    distance: r.points[203].d,
    duration: r.points[203].t,
  });
  const ghost = ghostOf([trim(a), trim(b)]);
  assert.equal(ghost.composite!.sections.length, 2);
  near(ghost.composite!.sections.at(-1)!.to, trim(a).distance);
});
test("ties are deterministic and use full precision; displayed ties do not beat faster pacing", () => {
  const a = attempt(0),
    b = attempt(1);
  assert.equal(courseReference([b, a]), a);
  const rows = [a, b].map((r) => recordedSplits(a, r));
  assert.equal(bestSections(rows)[0].ties.length, 2);
  assert.equal(ghostOf([a, b]).composite!.sections[0].run, b);
  const faster = attempt(2, 299.8);
  assert.equal(ghostOf([a, faster]).composite!.sections[0].run, faster);
  assert.equal(ghostOf([a, faster]).composite!.sections[0].ties.length, 1);
});
test("insufficient data, incompatible routes and GPS gaps never manufacture a complete ghost", () => {
  const a = attempt(0),
    b = attempt(1);
  assert.equal(theoreticalBest([a]).ghost, undefined);
  const gapped = (r: Run) => ({
    ...r,
    points: r.points.filter((_, i) => i < 30 || i > 35),
  });
  assert.equal(theoreticalBest([gapped(a), gapped(b)]).ghost, undefined);
  assert.ok(theoreticalBest([gapped(a), b]).ghost);
  const other = { ...b, points: b.points.map((p) => ({ ...p, lat: 1 })) };
  assert.equal(theoreticalBest([a, other]).ghost, undefined);
});
test("recipe restores paused progress, survives rename/order, rejects changed/deleted/new sources and corrupt data", () => {
  const a = attempt(0),
    b = attempt(1, 400, 300),
    runs = [a, b];
  const value = JSON.parse(JSON.stringify(bookmark([b, ghostOf(runs)], 123)));
  const loaded = decodeRuns(JSON.stringify(runs));
  assert.equal(restore(loaded, value)?.time, 123);
  const renamed = { ...a, name: "Renamed" };
  assert.equal(
    restore([b, renamed], value)?.pair[1].composite?.sections[0].run.name,
    "Renamed",
  );
  assert.equal(restore([a], value), undefined);
  assert.equal(restore([a, b, attempt(2)], value), undefined);
  const refreshed = { ...a, duration: a.duration + 1 };
  assert.equal(identity(refreshed), identity(a));
  assert.equal(restore([refreshed, b], value), undefined);
  assert.equal(restore(runs, { ...value, time: NaN }), undefined);
  assert.equal(restore(runs, { ...value, recipe: [] }), undefined);
  assert.equal(restore(runs, { ...value, time: -10 })?.time, 0);
  assert.equal(restore(runs, bookmark([a, b], 10))?.time, 10);
});

test("rounded section clocks balance the total without changing replay precision", () => {
  const sections = [{ seconds: 1.4 }, { seconds: 1.4 }, { seconds: 1.4 }];
  assert.deepEqual(sectionClocks(sections), [1, 2, 1]);
});

test("within-section changes in speed and short session endpoint holds survive replay", () => {
  const base = attempt(0, 300, 300);
  const points = base.points.map((p, i) => ({
    ...p,
    t: (i <= 50 ? p.t * 1.5 : i <= 100 ? 225 + (p.t - 150) * 0.5 : p.t) + 3,
  }));
  const run = { ...base, points, duration: base.duration + 8 };
  const ghost = ghostOf([run, attempt(1, 500, 500, 200)]);
  near(sample(ghost, "t", 2).d, 0);
  near(sample(ghost, "t", 153).d, 1000 / 3);
  near(sample(ghost, "t", 228).d, 500);
  near(sample(ghost, "t", ghost.duration - 2).d, ghost.distance);
  near(ghost.duration, run.duration);
});

test("out-and-back repetitions retain their lap-specific source pacing", () => {
  function laps(day: number, first: number, second: number) {
    return track(
      `Lap ${day}`,
      Array.from({ length: 401 }, (_, i) => {
        const d = i * 5,
          leg = Math.floor(d / 500),
          within = d % 500;
        const x = leg % 2 ? 500 - within : within;
        return {
          lat: 0,
          lon: x / 111195,
          t:
            1600000000 +
            day * 86400 +
            (d <= 1000
              ? (d * first) / 1000
              : first + ((d - 1000) * second) / 1000),
        };
      }),
    );
  }
  const a = laps(0, 300, 400),
    b = laps(1, 400, 300);
  const ghost = ghostOf([a, b]);
  near(ghost.duration, 600);
  assert.deepEqual(
    ghost.composite!.sections.map((s) => s.run),
    [a, b],
  );
  near(sample(ghost, "d", 1500).t, 450);
  near(compare(b, ghost).ghostDistance(1500), 1500);
});

// True distance and elapsed clock are independent of the synthetic GPS drift.
function observed(
  day: number,
  length: number,
  turn?: number,
  options: {
    drift?: (d: number) => number;
    from?: number;
    to?: number;
    speed?: number;
    pauseAt?: number;
  } = {},
) {
  const fixes = [];
  const speed = options.speed ?? 3.33;
  const from = options.from ?? 0,
    to = options.to ?? length;
  let elapsed = 0,
    paused = false;
  for (let i = 0; ; i++) {
    const d = Math.min(to, from + i * speed);
    const x = turn == null ? d : d <= turn ? d : 2 * turn - d;
    const p = {
      lat: ((options.drift?.(d) ?? 0) * (i % 2 ? 1 : -1)) / 111195,
      lon: x / 111195,
      t: 1600000000 + day * 86400 + elapsed,
    };
    fixes.push(p);
    if (!paused && options.pauseAt != null && d >= options.pauseAt) {
      paused = true;
      for (let s = 1; s <= 60; s++) fixes.push({ ...p, t: p.t + s });
      elapsed += 60;
    }
    if (d >= to) break;
    elapsed++;
  }
  return track(`Observed ${day}`, fixes);
}

test("uneven distance drift around a return cannot manufacture a faster composite", () => {
  const a = observed(0, 9940, 4970);
  const b = observed(1, 9940, 4970, { drift: (d) => (d < 4970 ? 0.35 : 0) });
  const c = observed(2, 9940, 4970, { drift: (d) => (d > 4970 ? 0.35 : 0) });
  const ghost = ghostOf([a, b, c]);
  assert.ok(
    ghost.duration > a.duration - 0.1,
    `${ghost.duration} vs ${a.duration}`,
  );
});

test("short endpoint recordings cannot win time from uncovered route distance", () => {
  const a = observed(0, 3060);
  const shortFinish = observed(1, 3060, undefined, { to: 3030 });
  const lateStart = observed(2, 3060, undefined, { from: 30 });
  assert.ok(recordedSplits(a, shortFinish).at(-1)!.gap);
  assert.ok(recordedSplits(a, lateStart)[0].gap);
  const ghost = ghostOf([a, shortFinish, lateStart]);
  assert.ok(ghost.duration > a.duration - 0.1);
});

test("pause after a shortened turnaround stays after every flat mapping crossing", () => {
  const a = observed(0, 3000, 1500);
  const b = observed(1, 2970, 1485, { speed: 4.5, pauseAt: 1485 });
  const alignment = compare(a, b),
    ghost = ghostOf([a, b]);
  for (const d of [1480, 1490, 1500, 1510, 1514]) {
    near(
      sample(ghost, "d", d).t,
      sample(b, "d", alignment.ghostDistance(d)).t,
      1e-5,
    );
  }
});

test("restored sources and sensor enrichment preserve recipes, older algorithms do not", () => {
  const a = attempt(0),
    b = attempt(1);
  const value = bookmark([a, ghostOf([a, b])], 42);
  assert.equal(restore([a], value), undefined);
  assert.equal(restore(decodeRuns(JSON.stringify([a, b])), value)?.time, 42);
  assert.equal(
    restore(
      [a, { ...b, points: b.points.map((p) => ({ ...p, hr: 140 })) }],
      value,
    )?.time,
    42,
  );
  assert.equal(
    restore([a, b], { ...value, ghost: "theoretical-v1" }),
    undefined,
  );
});
