import { useEffect, useMemo, useState } from "react";
import { Run } from "../engine/race";
import { recordedSplits } from "./history";
import { courseReference } from "./theoretical";

// Yield between attempts so opening a sheet or scrolling history stays responsive.
export function useRecordedSections(runs?: Run[]) {
  return useCourseMeasurements(runs, recordedSplits);
}

export function useCourseMeasurements<T>(
  runs: Run[] | undefined,
  measure: (reference: Run, run: Run) => T,
) {
  const reference = useMemo(
    () => (runs?.length ? courseReference(runs) : undefined),
    [runs],
  );
  const [loaded, setLoaded] = useState<{
    runs: Run[];
    rows: T[];
    measure: typeof measure;
  }>();
  useEffect(() => {
    if (!reference || !runs?.length) return;
    let cancelled = false,
      frame: number;
    const rows: T[] = [];
    let i = 0;
    function step() {
      if (cancelled) return;
      const start = performance.now();
      do {
        rows.push(measure(reference!, runs![i++]));
      } while (i < runs!.length && performance.now() - start < 5);
      if (i < runs!.length) frame = requestAnimationFrame(step);
      else setLoaded({ runs: runs!, rows, measure });
    }
    frame = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [reference, runs, measure]);
  return loaded?.runs === runs && loaded?.measure === measure
    ? loaded.rows
    : undefined;
}
