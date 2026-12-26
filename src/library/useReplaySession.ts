import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router } from "expo-router";
import { getSharedPayloads } from "expo-sharing";
import type { Run } from "../engine/recording";
import { hasDocuments } from "../imports/incoming";
import type { Pair } from "./catalog";
import type { createLibraryStore } from "./libraryStore";
import { bookmark } from "./replayBookmark";
import {
  launchReplay,
  replayRestoreError,
  resolveReplay,
} from "./replayDecisions";
import type { libraryStorage } from "./storage";

type Store = ReturnType<typeof createLibraryStore>;
type Storage = ReturnType<typeof libraryStorage>;

function hasIncoming() {
  if (hasDocuments()) return true;
  try {
    return getSharedPayloads().length > 0;
  } catch {
    return false;
  }
}

export function useReplaySession(
  store: Store,
  { library: { runs }, busy, failed }: ReturnType<Store["snapshot"]>,
  storage: Storage,
  say: (message: string) => void,
) {
  const [pair, select] = useState<Pair>();
  const [initialTime, setInitialTime] = useState(0);
  const [offered, offer] = useState(false);
  const [unsaved, warn] = useState(false);
  const playback = useRef({ elapsed: 0, lastWrite: 0 });
  const lifecycle = useRef({
    runs: undefined as Run[] | undefined,
    incoming: false,
    started: false,
    mounted: false,
  });

  const retry = useCallback(() => {
    if (!lifecycle.current.runs) lifecycle.current.incoming = hasIncoming();
    return store.load();
  }, [store]);

  const persist = useCallback(
    async (current?: Pair) => {
      playback.current.lastWrite = Date.now();
      try {
        await storage.saveBookmark(
          current ? bookmark(current, playback.current.elapsed) : undefined,
        );
        warn(false);
      } catch {
        warn(true);
      }
    },
    [storage],
  );

  const progress = useCallback(
    (time: number, paused: boolean) => {
      playback.current.elapsed = time;
      if (paused || Date.now() - playback.current.lastWrite >= 1000)
        void persist(pair);
    },
    [pair, persist],
  );

  const setReplay = useCallback((next?: Pair, time = 0) => {
    playback.current.elapsed = time;
    setInitialTime(time);
    select(next);
  }, []);

  const start = useCallback(
    (a: Run, b: Run) => {
      lifecycle.current.started = true;
      lifecycle.current.runs = store.snapshot().library.runs;
      offer(false);
      setReplay([a, b]);
      router.push("/replay");
    },
    [setReplay, store],
  );
  const resume = useCallback(() => {
    lifecycle.current.started = true;
    offer(false);
    router.push("/replay");
  }, []);

  useEffect(() => {
    const state = lifecycle.current;
    state.mounted = true;
    void retry();
    return () => {
      state.mounted = false;
    };
  }, [retry]);

  useEffect(() => {
    const state = lifecycle.current;
    if (busy || failed || state.runs === runs) return;
    const previous = state.runs;
    state.runs = runs;

    if (!previous) {
      const launchSnapshot = store.snapshot();
      const incoming = state.incoming || hasIncoming() || launchSnapshot.busy;
      const superseded = () => {
        const current = store.snapshot();
        return (
          !state.mounted ||
          state.started ||
          current !== launchSnapshot ||
          current.library.runs !== runs ||
          incoming ||
          hasIncoming()
        );
      };
      void storage
        .readBookmark()
        .then((value) => {
          const decision = launchReplay(runs, value, superseded());
          if (decision.action === "offer") {
            setReplay(decision.pair, decision.time);
            offer(true);
          } else if (decision.action === "discard") {
            void persist();
            say(decision.message);
          }
        })
        .catch(() => {
          if (!superseded()) say(replayRestoreError);
        });
      return;
    }

    const decision = resolveReplay(
      previous,
      runs,
      pair,
      playback.current.elapsed,
    );
    if (decision.action === "keep") return;
    if (decision.action === "resolve") {
      setReplay(decision.pair, decision.time);
      void persist(decision.pair);
    } else {
      setReplay();
      void persist();
      say(decision.message);
    }
  }, [busy, failed, pair, persist, runs, say, setReplay, storage, store]);

  const replay = useMemo(
    () => ({
      pair,
      select,
      initialTime,
      unsaved,
      persist,
      progress,
      resume: pair && offered ? resume : undefined,
    }),
    [pair, initialTime, unsaved, persist, progress, offered, resume],
  );

  return { replay, retry, start };
}
