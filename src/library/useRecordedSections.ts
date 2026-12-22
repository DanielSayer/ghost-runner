import { useEffect, useMemo, useState } from "react";
import { Run } from "../engine/race";
import { recordedSplits } from "./history";
import { courseReference } from "./theoretical";

// Yield between attempts so opening a sheet or scrolling history stays responsive.
export function useRecordedSections(runs?: Run[]) {
  const reference = useMemo(
    () => (runs?.length ? courseReference(runs) : undefined),
    [runs],
  );
  const [loaded, setLoaded] = useState<{
    runs: Run[];
    rows: ReturnType<typeof recordedSplits>[];
  }>();
  useEffect(() => {
    if (!reference || !runs?.length) return;
    let cancelled = false,
      frame: number;
    const rows: ReturnType<typeof recordedSplits>[] = [];
    let i = 0;
    function step() {
      if (cancelled) return;
      rows.push(recordedSplits(reference!, runs![i++]));
      if (i < runs!.length) frame = requestAnimationFrame(step);
      else setLoaded({ runs: runs!, rows });
    }
    frame = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [reference, runs]);
  return loaded?.runs === runs ? loaded?.rows : undefined;
}
