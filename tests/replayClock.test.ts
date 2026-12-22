import assert from "node:assert/strict";
import { test } from "node:test";
import { replayClock } from "../src/replay/replayClock";

test("follow receives every frame while the replay controls update less often", () => {
  const clock = replayClock(0);
  const frames: number[] = [];
  const unsubscribe = clock.subscribe(() => frames.push(clock.read()));
  const displays = Array.from({ length: 11 }, (_, i) =>
    clock.tick(i, i * 16, 100),
  );
  assert.deepEqual(frames, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(
    displays.filter((t) => t !== undefined),
    [0, 5, 10],
  );
  unsubscribe();
  clock.seek(15);
  assert.equal(frames.length, 11);
});

test("pause reads the latest frame, seeks publish immediately and clips stop exactly", () => {
  const clock = replayClock(12);
  const frames: number[] = [];
  clock.subscribe(() => frames.push(clock.read()));
  clock.tick(13, 0, 20);
  assert.equal(clock.tick(14, 16, 20), undefined);
  assert.equal(clock.read(), 14);
  clock.seek(19);
  assert.equal(clock.tick(21, 32, 20), 20);
  assert.deepEqual(frames, [13, 14, 19, 20]);
});
