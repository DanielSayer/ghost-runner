import { gaussianNoise } from "./gaussianNoise";
import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import type { Fix, Run } from "../src/engine/recording";
import { findEfforts, type Match } from "../src/engine/segmentMatch";

type XY = [number, number];
type Options = {
  speed?: number;
  every?: number;
  noise?: number;
  shift?: XY;
  seed?: number;
  // Stand still at a path distance, with or without fixes.
  pauses?: { at: number; seconds: number; silent?: boolean }[];
  // Drop fixes strictly inside these path distances.
  gaps?: XY[];
};
function lengthOf(path: XY[]) {
  return path.reduce(
    (sum, p, i) =>
      i ? sum + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0,
    0,
  );
}
// Run a path in metres at constant speed and record it like a watch.
function record(path: XY[], options: Options = {}): Run {
  const { speed = 4, every = 2, noise = 0, shift = [0, 0] } = options;
  const { pauses = [], gaps = [], seed = 1 } = options;
  const gauss = gaussianNoise(seed, noise);

  const along = [0];
  for (let i = 1; i < path.length; i++)
    along.push(along[i - 1] + lengthOf([path[i - 1], path[i]]));
  const total = along[along.length - 1];
  const fixes: Fix[] = [];
  function add(d: number, t: number) {
    if (gaps.some(([a, b]) => d > a && d < b)) return;
    let i = 1;
    while (i < path.length - 1 && along[i] < d) i++;
    const f = (d - along[i - 1]) / (along[i] - along[i - 1]),
      x = path[i - 1][0] + f * (path[i][0] - path[i - 1][0]),
      y = path[i - 1][1] + f * (path[i][1] - path[i - 1][1]);
    fixes.push({
      lat: 51 + (y + shift[1] + gauss()) / 111195,
      lon: (x + shift[0] + gauss()) / (111195 * Math.cos((51 * Math.PI) / 180)),
      t,
    });
  }
  let t = 0,
    d = 0;
  const waiting = [...pauses].sort((a, b) => a.at - b.at);
  while (d < total) {
    add(d, t);
    if (waiting.length && d + speed * every >= waiting[0].at) {
      const pause = waiting.shift()!;
      t += (pause.at - d) / speed;
      if (pause.at > d) add(pause.at, t);
      for (let s = every; s < pause.seconds && !pause.silent; s += every)
        add(pause.at, t + s);
      t += pause.seconds;
      add(pause.at, t);
      d = pause.at;
    }
    d += speed * every;
    t += every;
  }
  add(total, t - (d - total) / speed);
  return track("synthetic", fixes);
}
const RADIUS = 400 / (2 * Math.PI);
// Anticlockwise lap from the easternmost point, heading north.
function laps(count: number, from = 0): XY[] {
  return Array.from({ length: Math.round(count * 80) + 1 }, (_, i) => {
    const a = ((i / 80 + from) * 2 * Math.PI) % (2 * Math.PI);
    return [RADIUS * Math.cos(a) - RADIUS, RADIUS * Math.sin(a)];
  });
}
const lap = lengthOf(laps(1));
const near = (actual: number, expected: number, within: number, what = "") =>
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${what} expected ${expected} ± ${within}, got ${actual}`,
  );
const whole = (run: Run) => ({ from: 0, to: run.distance });
function times(matches: Match[], expected: XY[], within: number) {
  assert.equal(matches.length, expected.length, JSON.stringify(matches));
  matches.forEach((m, i) => {
    near(m.start, expected[i][0], within, `start ${i}`);
    near(m.end, expected[i][1], within, `end ${i}`);
  });
}
const winding: XY[] = [
  [0, 0],
  [400, 0],
  [400, 300],
  [800, 300],
  [900, 700],
  [500, 900],
];

test("marked occurrence is exact on its own recording", () => {
  const run = record(winding, { noise: 2 });
  for (const span of [
    { from: 123.4, to: 987.6 },
    { from: 200, to: 300 },
    whole(run),
  ]) {
    const [match, ...rest] = findEfforts(run, span, run);
    assert.equal(rest.length, 0);
    assert.equal(match.from, span.from);
    assert.equal(match.to, span.to);
    assert.equal(match.uncertain, false);
  }
  const all = findEfforts(run, whole(run), run)[0];
  assert.equal(all.start, 0);
  assert.equal(all.end, run.duration);
  // A reloaded copy is still the same recording.
  const copy = { ...run, points: run.points.map((p) => ({ ...p })) };
  assert.equal(
    findEfforts(run, { from: 123.4, to: 987.6 }, copy)[0].from,
    123.4,
  );
});

test("spans under 100 m or outside the recording match nothing", () => {
  const run = record(winding);
  for (const span of [
    { from: 0, to: 99 },
    { from: 300, to: 100 },
    { from: -5, to: 200 },
    { from: 100, to: run.distance + 5 },
    { from: NaN, to: 200 },
  ])
    assert.deepEqual(findEfforts(run, span, run), []);
});

test("finds a full route inside a warm-up and cool-down at another pace", () => {
  const route = record(winding);
  const longer = record(
    [[-600, -200], [-300, 0], ...winding, [200, 900], [0, 1200]],
    { speed: 3, every: 3, noise: 3, shift: [6, -5] },
  );
  const lead = lengthOf([
    [-600, -200],
    [-300, 0],
    [0, 0],
  ]);
  times(
    findEfforts(route, whole(route), longer),
    [[lead / 3, (lead + lengthOf(winding)) / 3]],
    4,
  );
});

test("drift and noise keep one match across recordings", () => {
  const route = record(winding, { noise: 2, seed: 9 });
  for (let seed = 1; seed <= 25; seed++) {
    const again = record(winding, {
      speed: 3.3,
      every: 1 + (seed % 5),
      noise: 1 + (seed % 4),
      shift: [(seed % 7) - 3, 8 - (seed % 9)],
      seed,
    });
    const span = { from: 250, to: 1500 };
    const matches = findEfforts(route, span, again);
    assert.equal(matches.length, 1, `seed ${seed}`);
    near(matches[0].start, 250 / 3.3, 8, `seed ${seed}`);
  }
});

test("5 to 10 laps each count once and share crossings", () => {
  const one = record(laps(1), { noise: 1 });
  for (const count of [5, 8, 10])
    for (let seed = 1; seed <= 5; seed++) {
      const session = record(laps(count), { noise: 2, seed });
      const matches = findEfforts(one, whole(one), session);
      times(
        matches,
        Array.from({ length: count }, (_, i): XY => [
          (i * lap) / 4,
          ((i + 1) * lap) / 4,
        ]),
        3,
      );
      for (let i = 1; i < count; i++) {
        assert.equal(matches[i].start, matches[i - 1].end);
        assert.equal(matches[i].from, matches[i - 1].to);
      }
    }
});

test("marking one lap finds the others around it", () => {
  const session = record(laps(6), { noise: 1.5, seed: 4 });
  const span = {
    from: (session.distance / 6) * 2,
    to: (session.distance / 6) * 3,
  };
  const matches = findEfforts(session, span, session);
  assert.equal(matches.length, 6);
  assert.equal(matches[2].from, span.from);
  assert.equal(matches[2].to, span.to);
  assert.equal(matches[1].end, matches[2].start);
  assert.equal(matches[2].end, matches[3].start);
});

test("partial laps do not count", () => {
  const one = record(laps(1));
  times(
    findEfforts(one, whole(one), record(laps(2.7, 0.5))),
    [
      [lap / 8, (lap * 3) / 8],
      [(lap * 3) / 8, (lap * 5) / 8],
    ],
    1,
  );
});

test("multi-lap spans keep every overlapping window", () => {
  const session = record(laps(5), { noise: 1 });
  const each = session.distance / 5;
  const matches = findEfforts(session, { from: each, to: each * 3 }, session);
  times(
    matches,
    [0, 1, 2, 3].map((i): XY => [(i * lap) / 4, ((i + 2) * lap) / 4]),
    3,
  );
  assert.equal(matches[0].end, matches[2].start);
  assert.equal(matches[1].from, each);
});

test("long multi-lap spans count laps instead of borrowing one", () => {
  const eight = record(laps(8));
  assert.equal(findEfforts(eight, whole(eight), record(laps(7))).length, 0);
  assert.equal(findEfforts(eight, whole(eight), record(laps(9))).length, 2);
});

test("reversed laps and routes are rejected", () => {
  const one = record(laps(1)),
    route = record(winding);
  assert.deepEqual(
    findEfforts(one, whole(one), record(laps(5).reverse(), { noise: 2 })),
    [],
  );
  assert.deepEqual(
    findEfforts(route, whole(route), record([...winding].reverse())),
    [],
  );
});

test("out and back separates directions", () => {
  const road: XY[] = [
    [0, 0],
    [1000, 0],
    [0, 0],
  ];
  const run = record(road, { noise: 1 });
  times(
    findEfforts(record([road[0], road[1]]), { from: 300, to: 600 }, run),
    [[75, 150]],
    3,
  );
  times(
    findEfforts(record([road[1], road[2]]), { from: 300, to: 600 }, run),
    [[325, 400]],
    3,
  );
  // Both legs together, twice over.
  const both = record(road);
  const twice = record([...road, ...road.slice(1)], { noise: 1 });
  times(
    findEfforts(both, whole(both), twice),
    [
      [0, 500],
      [500, 1000],
    ],
    3,
  );
  // Turning early is not the full stretch.
  assert.deepEqual(
    findEfforts(
      both,
      whole(both),
      record([
        [0, 0],
        [900, 0],
        [0, 0],
      ]),
    ),
    [],
  );
});

const hill: XY[] = [
  [0, 0],
  [0, 120],
];
test("short hill repeats exclude recoveries and rests at the bottom", () => {
  const climb = record(hill);
  const repeats: XY[] = [[-300, 0], hill[0]];
  const pauses = [];
  const expected: XY[] = [];
  let resting = 0;
  for (let i = 0; i < 6; i++) {
    const at = 300 + i * 240;
    pauses.push({ at, seconds: 60 });
    resting += 60;
    expected.push([at / 4 + resting, (at + 120) / 4 + resting]);
    repeats.push(hill[1], hill[0]);
  }
  times(
    findEfforts(climb, whole(climb), record(repeats, { pauses })),
    expected,
    1,
  );
  for (let seed = 1; seed <= 10; seed++)
    times(
      findEfforts(
        climb,
        whole(climb),
        record(repeats, { pauses, noise: 1.5, seed }),
      ),
      expected,
      5,
    );
});

test("100 m hills survive drift and sparse fixes, but not turning early", () => {
  const climb = record([
    [0, 0],
    [0, 101],
  ]);
  const session = (top: number, options: Options) => {
    const path: XY[] = [[-200, 0]];
    for (let i = 0; i < 6; i++) path.push([0, 0], [0, top]);
    return record([...path, [0, 0]], options);
  };
  for (let seed = 1; seed <= 20; seed++)
    assert.equal(
      findEfforts(
        climb,
        whole(climb),
        session(101, {
          speed: 3,
          every: 1 + (seed % 4),
          noise: 1,
          shift: [4 - (seed % 9), (seed % 7) - 3],
          seed,
        }),
      ).length,
      6,
      `seed ${seed}`,
    );
  assert.deepEqual(
    findEfforts(climb, whole(climb), session(80, { every: 1 })),
    [],
  );
});

test("moved copies of a recording are not the same recording", () => {
  const run = record(winding);
  const moved = {
    ...run,
    points: run.points.map((p) => ({ ...p, lon: p.lon + 0.1 })),
  };
  assert.deepEqual(findEfforts(run, whole(run), moved), []);
});

test("shortcuts are rejected", () => {
  const route = record(winding);
  assert.deepEqual(
    findEfforts(
      route,
      whole(route),
      record([winding[0], winding[1], winding[3], winding[4], winding[5]]),
    ),
    [],
  );
  const corner = record([
    [0, 0],
    [80, 0],
    [80, 80],
  ]);
  times(
    findEfforts(
      corner,
      whole(corner),
      record(
        [
          [0, 0],
          [80, 0],
          [80, 80],
        ],
        { every: 1 },
      ),
    ),
    [[0, 40]],
    0.1,
  );
  assert.deepEqual(
    findEfforts(
      corner,
      whole(corner),
      record([
        [-100, -100],
        [0, 0],
        [80, 80],
        [150, 150],
      ]),
    ),
    [],
  );
  const one = record(laps(1));
  const cut = laps(1).filter((_, i) => i < 20 || i > 45);
  assert.deepEqual(findEfforts(one, whole(one), record(cut)), []);
});

test("long detours are rejected", () => {
  const route = record([
    [0, 0],
    [800, 0],
  ]);
  assert.deepEqual(
    findEfforts(
      route,
      whole(route),
      record([
        [0, 0],
        [400, 0],
        [400, 90],
        [400, 0],
        [800, 0],
      ]),
    ),
    [],
  );
});

test("pauses inside an effort count, pauses at the line do not", () => {
  const road: XY[] = [
    [0, 0],
    [1000, 0],
  ];
  const route = record(road),
    span = { from: 200, to: 800 };
  const pauses = [
    { at: 200, seconds: 40 },
    { at: 500, seconds: 30 },
    { at: 800, seconds: 40 },
  ];
  times(findEfforts(route, span, record(road, { pauses })), [[90, 270]], 0.5);
  // Jitter while standing does not end or duplicate the effort.
  times(
    findEfforts(route, span, record(road, { pauses, noise: 1.5, every: 1 })),
    [[90, 270]],
    5,
  );
  // The marked effort follows the same rule at its exact distance.
  const own = record(road, { pauses });
  const [marked] = findEfforts(own, span, own);
  near(marked.start, 90, 0.01);
  near(marked.end, 270, 0.01);
});

test("crossing times interpolate between sparse fixes", () => {
  const road: XY[] = [
    [0, 0],
    [1000, 0],
  ];
  const matches = findEfforts(
    record(road),
    { from: 205, to: 795 },
    record(road, { every: 9 }),
  );
  times(matches, [[205 / 4, 795 / 4]], 0.1);
  assert.equal(matches[0].uncertain, false);
});

test("only missing data inside the effort makes it uncertain", () => {
  const road: XY[] = [
    [0, 0],
    [1500, 0],
  ];
  const route = record(road),
    span = { from: 500, to: 1000 };
  const uncertain = (gap: XY) =>
    findEfforts(route, span, record(road, { gaps: [gap] })).map(
      (m) => m.uncertain,
    );
  assert.deepEqual(uncertain([700, 780]), [true]);
  assert.deepEqual(uncertain([460, 540]), [true]);
  assert.deepEqual(uncertain([960, 1040]), [true]);
  assert.deepEqual(uncertain([700, 730]), [false]);
  assert.deepEqual(uncertain([300, 400]), [false]);
  assert.deepEqual(uncertain([1100, 1200]), [false]);
  // Most of the stretch is unrecorded.
  assert.deepEqual(uncertain([550, 900]), []);
  const silent = record(road, {
    pauses: [{ at: 700, seconds: 20, silent: true }],
  });
  assert.equal(findEfforts(route, span, silent)[0].uncertain, true);
});

test("a gap across a bend cannot prove the route", () => {
  const one = record(laps(1));
  const session = record(laps(3), {
    gaps: [[lap * 1.2, lap * 1.75]],
  });
  times(
    findEfforts(one, whole(one), session),
    [
      [0, lap / 4],
      [lap / 2, (3 * lap) / 4],
    ],
    1,
  );
});

test("marked occurrence survives its own missing data, flagged", () => {
  const run = record(
    [
      [0, 0],
      [1500, 0],
    ],
    { gaps: [[600, 900]] },
  );
  const matches = findEfforts(run, { from: 500, to: 1000 }, run);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].from, 500);
  assert.equal(matches[0].uncertain, true);
});

test("a false start is one effort", () => {
  const route = record([
    [0, 0],
    [600, 0],
  ]);
  const matches = findEfforts(
    route,
    whole(route),
    record([
      [-100, 0],
      [22, 0],
      [-20, 0],
      [700, 0],
    ]),
  );
  times(matches, [[(122 + 42 + 20) / 4, (122 + 42 + 620) / 4]], 1);
});
test("falling short of the gate cannot earn a reliable result", () => {
  const route = record([
    [0, 0],
    [400, 0],
  ]);
  const short = record([
    [0, 0],
    [389, 0],
  ]);
  const result = findEfforts(route, whole(route), short);
  assert.ok(result.every((e) => e.uncertain));
});

test("a single GPS spike does not lose an effort", () => {
  const route = record(winding),
    run = record(winding, { speed: 3 });
  const spiked = track(
    "spike",
    run.points.map((p, i) => (i === 200 ? { ...p, lat: p.lat + 0.002 } : p)),
  );
  assert.equal(findEfforts(route, whole(route), spiked).length, 1);
});

test("elsewhere matches nothing", () => {
  const route = record(winding);
  assert.deepEqual(
    findEfforts(route, whole(route), record(winding, { shift: [80, 80] })),
    [],
  );
  assert.deepEqual(
    findEfforts(route, whole(route), record(winding, { shift: [9000, 0] })),
    [],
  );
});

test("long recordings stay quick", () => {
  // 100 laps at 1 Hz, about 10,000 fixes, against single and 25 lap spans.
  const session = record(laps(100), { every: 1, noise: 1 });
  const one = record(laps(1)),
    many = record(laps(25));
  const started = performance.now();
  assert.equal(findEfforts(one, whole(one), session).length, 100);
  assert.equal(findEfforts(many, whole(many), session).length, 76);
  const took = performance.now() - started;
  assert.ok(took < 3000, `${took} ms`);
});

test("a legacy marked span uses the activity's session-relative clock", () => {
  const legacy = record([
    [0, 0],
    [400, 0],
  ]);
  delete legacy.gpsStart;
  const shift = 8;
  const activity = {
    ...legacy,
    start: legacy.start - shift,
    gpsStart: legacy.start,
    duration: legacy.duration + shift,
    points: legacy.points.map((point) => ({ ...point, t: point.t + shift })),
  };
  const span = { from: 37, to: 171 };
  const [marked] = findEfforts(legacy, span, legacy);
  assert.ok(marked);
  assert.deepEqual(findEfforts(legacy, span, activity), [
    { ...marked, start: marked.start + shift, end: marked.end + shift },
  ]);
});
