import { fitBox, extent } from "../src/explore/view";
import test from "node:test";
import assert from "node:assert/strict";
import { paint, indexRuns, historyLines, type Box } from "../src/explore/atlas";
import {
  year,
  span,
  splitDates,
  periodAtlas,
  overlap,
  recentDays,
} from "../src/explore/periods";
import { localDay } from "../src/library/discovery";

function drain<T>(work: Generator<void, T>) {
  for (;;) {
    const s = work.next();
    if (s.done) return s.value;
  }
}
function run(year: number, day: number, lat = 0) {
  return {
    name: "loop",
    start: new Date(year, 0, day, 23, 59).getTime() / 1000,
    duration: 80,
    distance: 400,
    points: [0, 0.002, 0].map((lon, i) => ({
      lon,
      lat,
      t: i * 40,
      d: i * 200,
    })),
  };
}
const box: Box = [-0.001, -0.001, 0.003, 0.004];
test("calendar ranges include the whole last local day and handle year boundaries", () => {
  const r = run(2025, 31);
  const all = drain(indexRuns([r, run(2026, 1)]));
  const single = span(localDay(r), localDay(r));
  const chosen = periodAtlas(all, { first: single }, false);
  assert.deepEqual([...chosen.tracks.keys()], [r]);
  assert.ok(overlap(single, year(2025)));
  assert.ok(!overlap(single, year(2026)));
  assert.equal(periodAtlas(all, { first: year(2024) }, false).tracks.size, 0);
  assert.equal(
    recentDays(2, new Date(2026, 0, 1)).from,
    new Date(2025, 11, 31).getTime(),
  );
  assert.deepEqual(splitDates([localDay(r), localDay(run(2026, 1))]), {
    first: year(2025),
    second: year(2026),
  });
});
test("scrubbing back and forth reuses edges and applies both heat scales in date order", () => {
  const runs = Array.from({ length: 15 }, (_, i) => run(2025, i + 1));
  const all = drain(indexRuns([...runs].reverse()));
  const timeline = periodAtlas(all, undefined, true);
  assert.deepEqual([...timeline.tracks.keys()], runs);
  const scene = drain(paint(timeline, box, 0.00002));
  for (const [through, unique, passes] of [
    [1, 0, 1],
    [3, 1, 2],
    [5, 2, 3],
    [10, 3, 3],
    [2, 1, 1],
  ]) {
    assert.ok(historyLines(scene, through, false)[unique].length);
    assert.ok(historyLines(scene, through, true)[passes].length);
  }
  assert.equal(historyLines(scene, 0, false).flat().length, 0);
  assert.ok(
    scene.history?.every(
      (h) => h.at.runs.length <= 4 && h.at.passes.length <= 4,
    ),
  );
});
test("same-grid comparisons distinguish both exclusive paths and shared paths in either order", () => {
  const atlas = drain(
    indexRuns([
      run(2025, 1),
      run(2024, 1),
      run(2024, 2, 0.001),
      run(2025, 2, 0.002),
      run(2023, 1, 0.003),
    ]),
  );
  const view = periodAtlas(
    atlas,
    { first: year(2025), second: year(2024) },
    false,
  );
  const scene = drain(paint(view, box, 0.00002));
  assert.equal(scene.visible.size, 4);
  for (const [i, y] of [0.002, 0.001, 0].entries()) {
    assert.ok(scene.lines[i].length);
    assert.ok(scene.lines[i].every(([p]) => Math.abs(p[1] - y) < 1e-8));
  }
});

test("fitting a route leaves space for the controls and key", () => {
  const size = { width: 360, height: 420 };
  const v = fitBox([0, 0, 1, 1], size);
  const [, bottom, , top] = extent(v, size);
  assert.ok((top - 1) / v.scale >= 56);
  assert.ok(-bottom / v.scale >= 120);
});
