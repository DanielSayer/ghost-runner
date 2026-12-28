import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router } from "expo-router";
import { hasRoute, type Run } from "../engine/recording";
import type { Pair } from "./catalog";
import type { createLibraryStore } from "./libraryStore";
import { resolveReplay } from "./replayDecisions";

type Store = ReturnType<typeof createLibraryStore>;

export function useReplaySession(
  store: Store,
  { library: { runs }, busy, failed }: ReturnType<Store["snapshot"]>,
  say: (message: string) => void,
) {
  const [pair, select] = useState<Pair>();
  const [initialTime, setInitialTime] = useState(0);
  const elapsed = useRef(0);
  const known = useRef<Run[]>(undefined);

  const progress = useCallback((time: number) => {
    elapsed.current = time;
  }, []);

  const setReplay = useCallback((next?: Pair, time = 0) => {
    elapsed.current = time;
    setInitialTime(time);
    select(next);
  }, []);

  const start = useCallback(
    (a: Run, b: Run) => {
      if (!hasRoute(a) || !hasRoute(b)) return;
      known.current = store.snapshot().library.runs;
      setReplay([a, b]);
      router.push("/replay");
    },
    [setReplay, store],
  );

  useEffect(() => {
    void store.load();
  }, [store]);

  // An open replay follows renames and refreshes, and closes if a run goes.
  useEffect(() => {
    if (busy || failed || known.current === runs) return;
    const previous = known.current;
    known.current = runs;
    if (!previous) return;
    const decision = resolveReplay(runs, pair, elapsed.current);
    if (decision.action === "keep") return;
    if (decision.action === "resolve") setReplay(decision.pair, decision.time);
    else {
      setReplay();
      say(decision.message);
    }
  }, [busy, failed, pair, runs, say, setReplay]);

  const replay = useMemo(
    () => ({ pair, select, initialTime, progress }),
    [pair, initialTime, progress],
  );

  return { replay, start };
}
