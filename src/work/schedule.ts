export const animationFrames = {
  now: () => performance.now(),
  request: (tick: () => void) => requestAnimationFrame(tick),
  cancel: (frame: number) => cancelAnimationFrame(frame),
};

export function schedule<T>(
  work: Generator<void, T>,
  frames: {
    now: () => number;
    request: (tick: () => void) => number;
    cancel: (frame: number) => void;
  },
  done: (value: T) => void,
  fail: (error: unknown) => void,
) {
  let active = true;
  let frame = frames.request(tick);

  function tick() {
    if (!active) return;
    const start = frames.now();
    do {
      let step: IteratorResult<void, T>;
      try {
        step = work.next();
      } catch (error) {
        if (active) fail(error);
        return;
      }
      if (!active) return;
      if (step.done) {
        done(step.value);
        return;
      }
    } while (frames.now() - start < 5);
    frame = frames.request(tick);
  }

  return () => {
    active = false;
    frames.cancel(frame);
  };
}
