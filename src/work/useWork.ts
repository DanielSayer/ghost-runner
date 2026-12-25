import { useEffect, useState } from "react";
import { animationFrames, schedule } from "./schedule";

export function useWork<T>(work: Generator<void, T> | undefined) {
  const [ready, setReady] = useState<{ work: Generator<void, T>; value: T }>();
  const [failed, setFailed] = useState<{
    work: Generator<void, T>;
    error: unknown;
  }>();
  useEffect(() => {
    if (!work) return;
    return schedule(
      work,
      animationFrames,
      (value) => setReady({ work, value }),
      (error) => setFailed({ work, error }),
    );
  }, [work]);
  return {
    value: ready?.work === work ? ready?.value : undefined,
    previous: ready?.value,
    failure: failed?.work === work ? failed : undefined,
  };
}
