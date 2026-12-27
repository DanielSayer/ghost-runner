import { keys } from "../storage/banks";
import { units } from "../settings/preferences";
import { useAppearance } from "../ui/Appearance";
import {
  decodeSegments,
  definition,
  segmentKey,
  Segment,
  Result,
} from "./model";
import Storage from "../storage/storage";
import { router, usePathname } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Run } from "../engine/recording";

import { scan, resolveSaved } from "./discover";
import {
  editSaved,
  mergeResults,
  recordMatches,
  seedMatch,
  unmatched,
  type MatchCache,
} from "./catalog";
import { animationFrames, schedule } from "../work/schedule";

export function useSegments(runs: Run[]) {
  const [saved, setSaved] = useState<Segment[]>();
  const [error, fail] = useState(false);
  const [retry, reload] = useState(0);
  const [writing, setWriting] = useState(false);
  const lock = useRef(false);
  const [current, choose] = useState<string>();
  const [preview, setPreview] = useState<{ runs: Run[]; result: Result }>();
  const [initial, setInitial] = useState<Run>();
  const [focus, setFocus] = useState<Run>();
  const path = usePathname();
  const [idleRuns, allowDiscovery] = useState<Run[]>();
  useEffect(() => {
    if (path !== "/" || runs.length < 2 || runs === idleRuns) return;
    const timer = setTimeout(() => allowDiscovery(runs), 1200);
    return () => clearTimeout(timer);
  }, [path, runs, idleRuns]);
  const [exploring, exploreSegments] = useState(false);
  const visible =
    (path === "/explore" && exploring) ||
    (path === "/" && idleRuns === runs) ||
    ["/segments", "/summary", "/segment"].includes(path);
  const [discovered, publish] = useState<{ runs: Run[]; rows: Result[] }>();
  const [matched, remember] = useState<{
    runs: Run[];
    rows: MatchCache;
  }>();
  const automatic = discovered?.runs === runs ? discovered.rows : undefined;
  const cache = matched?.runs === runs ? matched.rows : undefined;
  const required = useMemo(
    () => (saved ? unmatched(saved, runs, cache) : undefined),
    [saved, cache, runs],
  );
  const needsMatch = required !== undefined && required.length > 0;
  const { prefs } = useAppearance();
  const results = useMemo(
    () =>
      saved && !needsMatch
        ? mergeResults(saved, cache, automatic ?? [], units(prefs))
        : undefined,
    [saved, cache, automatic, needsMatch, prefs],
  );
  // A failed generator is exhausted. Retry must start a fresh scan of the same runs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const discovery = useMemo(() => scan(runs), [runs, retry]);
  useEffect(() => {
    let active = true;
    Storage.getItem(keys.segments)
      .then((raw) => {
        if (active) setSaved(decodeSegments(raw));
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  useEffect(() => {
    const matchingMedals =
      needsMatch && (path === "/achievements" || path === "/results");
    if (
      (!visible && !matchingMedals) ||
      error ||
      !saved ||
      (!needsMatch && automatic)
    )
      return;
    const work = needsMatch ? resolveSaved(runs, required) : discovery;
    return schedule(
      work,
      animationFrames,
      (value) => {
        if (needsMatch) {
          remember((previous) => ({
            runs,
            rows: recordMatches(
              previous?.runs === runs ? previous.rows : undefined,
              required,
              value,
            ),
          }));
        } else publish({ runs, rows: value });
      },
      () => fail(true),
    );
  }, [
    visible,
    path,
    error,
    saved,
    needsMatch,
    automatic,
    runs,
    required,
    discovery,
  ]);
  function open(s: Segment, run?: Run, replace = false) {
    setPreview(undefined);
    choose(segmentKey(s));
    setFocus(run);
    if (replace) router.replace("/segment");
    else router.push("/segment");
  }
  async function write(s: Segment, remove = false) {
    if (!saved || lock.current) return false;
    const next = editSaved(saved, s, remove);
    if (!next) return false;
    lock.current = true;
    setWriting(true);
    try {
      await Storage.setItem(keys.segments, JSON.stringify(next));
      if (!remove) {
        remember((previous) => {
          const current = previous?.runs === runs ? previous.rows : undefined;
          const rows = seedMatch(current, s, automatic);
          return rows && rows !== current ? { runs, rows } : previous;
        });
      }
      setSaved(next);
      return true;
    } catch {
      return false;
    } finally {
      lock.current = false;
      setWriting(false);
    }
  }
  return {
    results,
    exploreSegments,
    scanning: !error && (!results || !automatic),
    saved,
    writing,
    current,
    preview: preview?.runs === runs ? preview.result : undefined,
    compareStretch: (result: Result) => {
      open(result.route, result.route.source);
      setPreview({ runs, result });
    },
    initial,
    focus,
    open,
    error,
    write,
    retry: () => {
      fail(false);
      reload((n) => n + 1);
    },
    create: (run?: Run) => {
      setInitial(run);
      router.push("/new-segment");
    },
    save: async (
      run: Run,
      span: { from: number; to: number },
      name: string,
    ) => {
      if (!runs.includes(run)) return false;
      const s = definition(run, span, name);
      if (!(await write(s))) return false;
      open(s, run, true);
      return true;
    },
  };
}
