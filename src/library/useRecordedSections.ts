import { useMemo } from "react";
import { useWork } from "../work/useWork";
import type { Run } from "../engine/recording";
import { recordedSplits } from "./splitTiming";
import { courseReference } from "./theoretical";

// Yield between attempts so opening a sheet or scrolling history stays responsive.
export function useRecordedSections(runs?: Run[]) {
  return useCourseMeasurements(runs, recordedSplits);
}

export function useCourseMeasurements<T>(
  runs: Run[] | undefined,
  measure: (reference: Run, run: Run) => T,
) {
  const work = useMemo(() => {
    if (!runs?.length) return;
    const reference = courseReference(runs);
    return (function* () {
      const rows: T[] = [];
      for (const run of runs) {
        rows.push(measure(reference, run));
        if (rows.length < runs.length) yield;
      }
      return rows;
    })();
  }, [runs, measure]);
  return useWork(work).value;
}
