import { useUnits } from "../ui/Appearance";
import {
  metres,
  decodeSegments,
  definition,
  segmentKey,
  Segment,
  Result,
} from "./model";
import Storage from "../settings/storage";
import { router, usePathname } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { identity } from "../engine/recording";
import { Run } from "../engine/race";

import { scan, resolveSaved, duplicate } from "./discover";

const key = "ghost-segments-v1";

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
    rows: Map<string, Result | null>;
  }>();
  const automatic = discovered?.runs === runs ? discovered.rows : undefined;
  const cache = matched?.runs === runs ? matched.rows : undefined;
  const required = useMemo(
    () =>
      saved?.filter(
        (s) =>
          !cache?.has(segmentKey(s)) &&
          runs.some(
            (r) => identity(r) === s.sourceId && s.to <= r.distance + 1e-6,
          ),
      ),
    [saved, cache, runs],
  );
  const needsMatch = !!required?.length;
  const { unit, scale } = useUnits();
  const results = useMemo(() => {
    if (!saved || needsMatch) return;
    const mine = saved.flatMap((s) => {
      const row = cache?.get(segmentKey(s));
      return row
        ? [{ route: { ...row.route, name: s.name }, efforts: row.efforts }]
        : [];
    });
    return [
      ...mine,
      ...(automatic ?? [])
        .filter((item) => !duplicate(item.route, mine))
        .map((item) => {
          if (unit === "km") return item;
          const { route } = item;
          const d = route.to - route.from;
          return {
            ...item,
            route: {
              ...route,
              name:
                (d / scale).toFixed(2) +
                " mi" +
                route.name.slice(metres(d).length),
            },
          };
        }),
    ];
  }, [saved, cache, automatic, needsMatch, unit, scale]);
  const [generation, reset] = useState(0);
  const discovery = useMemo(
    () => ({ work: scan(runs, []), generation }),
    [runs, generation],
  );
  useEffect(() => {
    let active = true;
    Storage.getItem(key)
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
    if (!visible || error || !saved || (!needsMatch && automatic)) return;
    const work = needsMatch ? resolveSaved(runs, required!) : discovery.work;
    let frame: number;
    function tick() {
      const then = performance.now();
      try {
        do {
          const step = work.next();
          if (step.done) {
            if (needsMatch) {
              const rows = new Map(cache);
              for (const s of required!) rows.set(segmentKey(s), null);
              for (const r of step.value) rows.set(segmentKey(r.route), r);
              remember({ runs, rows });
            } else publish({ runs, rows: step.value });
            return;
          }
        } while (performance.now() - then < 5);
        frame = requestAnimationFrame(tick);
      } catch {
        fail(true);
      }
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [
    runs,
    visible,
    error,
    saved,
    automatic,
    required,
    needsMatch,
    cache,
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
    if (!saved || lock.current || !s.name.trim()) return false;
    lock.current = true;
    setWriting(true);
    try {
      const { sourceId, from, to, name } = s;
      const next = saved.filter((item) => segmentKey(item) !== segmentKey(s));
      if (!remove) next.unshift({ sourceId, from, to, name: name.trim() });
      await Storage.setItem(key, JSON.stringify(next));
      const found = automatic?.find(
        (r) => segmentKey(r.route) === segmentKey(s),
      );
      if (!remove && found && !cache?.has(segmentKey(s))) {
        remember({ runs, rows: new Map(cache).set(segmentKey(s), found) });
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
      reset((n) => n + 1);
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
