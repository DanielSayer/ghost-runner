import mark from "../src/brand/mark.json";
import { palettes } from "../src/ui/palettes";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { story } from "../src/share/story";
import { synthetic, example } from "../scripts/shareExample";
test("only anonymous splits cross into the film, with the winner's deficit highlighted", () => {
  const s = story(...example);
  assert.deepEqual(Object.keys(s).sort(), [
    "gaps",
    "metres",
    "moment",
    "splits",
    "times",
  ]);
  assert.equal(s.splits[0], 0);
  assert.ok(Math.abs(s.splits[250] - 675) < 0.001);
  assert.equal(s.splits.at(-1), s.times[0]);
  assert.ok(s.gaps[s.moment] < -26);
  assert.equal(s.gaps.at(-1), 18);
  const reverse = story(example[1], example[0]);
  assert.equal(reverse.gaps.at(-1), -18);
  assert.ok(reverse.gaps[reverse.moment] > 26);
});
test("wire to wire, ties and watch bounds", () => {
  const a = example[0];
  const s = story(
    a,
    synthetic((f) => 20 * f),
  );
  assert.equal(s.moment, 500);
  assert.equal(story(a, a).moment, 0);
  assert.equal(story(a, { ...a, duration: a.duration + 3 }).gaps.at(-1), 3);
});

test("film keeps a common clock through a pass and freezes at the first finish", () => {
  const surface = {
    getContext: () => ({
      beginPath() {},
      lineTo() {},
      stroke() {},
      fillRect() {},
    }),
  };
  const frame = runInNewContext(
    readFileSync("src/share/film.js", "utf8") + "\nframe",
    {
      document: { querySelector: () => surface, createElement: () => surface },
      Path2D: class {},
      window: { palette: palettes[0], mark },
    },
  );
  const race = story(...example);
  const hook = frame(race, 0);
  assert.ok(hook.b > hook.a);
  assert.equal(hook.gap, race.gaps[race.moment]);
  const other = race.splits.map((time, i) => time + race.gaps[i]);
  function elapsed(times: number[], fraction: number) {
    const index = fraction * (times.length - 1);
    const i = Math.floor(index);
    return times[i] + (times[Math.ceil(index)] - times[i]) * (index - i);
  }
  let previous = 0;
  for (let i = 48; i <= 288; i++) {
    const { a, b, f, gap } = frame(race, i / 24);
    assert.ok(f >= previous && f <= 1);
    previous = f;
    assert.ok(Math.abs(elapsed(race.splits, a) - elapsed(other, b)) < 1e-6);
    if (i < 288) assert.equal(Math.sign(a - b), Math.sign(gap));
  }
  const result = frame(race, 14);
  const finish = frame(race, 12);
  assert.deepEqual([result.a, result.b], [finish.a, finish.b]);
  assert.equal(result.a, 1);
  assert.ok(result.b < 1);
  assert.equal(result.gap, 18);
  const reverse = frame(story(example[1], example[0]), 14);
  assert.equal(reverse.b, 1);
  assert.ok(reverse.a < 1);
  assert.equal(frame(story(example[0], example[0]), 14).level, true);
});
