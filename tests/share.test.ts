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
