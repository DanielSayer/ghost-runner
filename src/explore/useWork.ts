import { useEffect, useState } from "react";

// Keep the last completed layer on screen while the next one is computed.
export function useWork<T>(work: Generator<void, T> | undefined) {
  const [ready, set] = useState<{ work: Generator<void, T>; value: T }>();
  useEffect(() => {
    if (!work) return;
    let frame: number;
    function tick() {
      const start = performance.now();
      do {
        const result = work!.next();
        if (result.done) {
          set({ work: work!, value: result.value });
          return;
        }
      } while (performance.now() - start < 5);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [work]);
  return {
    value: ready?.work === work ? ready?.value : undefined,
    previous: ready?.value,
  };
}
