import assert from "node:assert/strict";
import { test } from "node:test";
import { schedule } from "../src/work/schedule";

test("frame budget yields, cancellation suppresses stale frames, and work resumes", () => {
  let pending: (() => void) | undefined;
  function next() {
    const tick = pending;
    assert.ok(tick, "expected a pending frame");
    pending = undefined;
    tick();
  }
  let time = 0;
  const frames = {
    now: () => time,
    request: (tick: () => void) => {
      pending = tick;
      return 1;
    },
    cancel: () => {},
  };
  const steps: number[] = [];
  const results: string[] = [];
  const work = (function* () {
    for (let i = 0; i < 4; i++) {
      steps.push(i);
      time += 3;
      yield;
    }
    return "ready";
  })();
  const stop = schedule(
    work,
    frames,
    (value) => results.push(value),
    (error) => {
      throw error;
    },
  );
  next();
  assert.deepEqual(steps, [0, 1]);
  stop();
  next();
  assert.deepEqual(steps, [0, 1]);
  schedule(
    work,
    frames,
    (value) => results.push(value),
    (error) => {
      throw error;
    },
  );
  next();
  assert.deepEqual(steps, [0, 1, 2, 3]);
  next();
  assert.deepEqual(results, ["ready"]);
});

test("generator exceptions report failure on the frame that encounters them", () => {
  let next = () => {};
  const error = new Error("bad scan");
  const work = (function* () {
    throw error;
  })();
  const errors: unknown[] = [];
  schedule(
    work,
    {
      now: () => 0,
      request: (tick) => {
        next = tick;
        return 1;
      },
      cancel: () => {},
    },
    () => assert.fail("published a success"),
    (failure) => errors.push(failure),
  );
  assert.deepEqual(errors, []);
  next();
  assert.deepEqual(errors, [error]);
});
