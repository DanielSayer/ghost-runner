import Storage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Run } from "../engine/race";
import {
  decodeSegments,
  definition,
  segmentKey,
  Segment,
  Result,
} from "./model";
import { scan } from "./discover";

const key = "ghost-segments-v1";

export function useSegments(runs: Run[]) {
  const [saved, setSaved] = useState<Segment[]>();
  const [error, fail] = useState(false);
  const [retry, reload] = useState(0);
  const [writing, setWriting] = useState(false);
  const lock = useRef(false);
  const [current, choose] = useState<string>();
  const [initial, setInitial] = useState<Run>();
  const [focus, setFocus] = useState<Run>();
  const [snapshot, show] = useState<{
    runs: Run[];
    saved: Segment[];
    results: Result[];
  }>();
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
    if (!saved) return;
    const work = scan(runs, saved);
    let frame: number;
    function tick() {
      const then = performance.now();
      do {
        const step = work.next();
        if (step.done) {
          show({ runs, saved: saved!, results: step.value });
          return;
        }
      } while (performance.now() - then < 5);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [runs, saved]);
  const results =
    snapshot?.runs === runs && snapshot.saved === saved
      ? snapshot.results
      : undefined;
  function open(s: Segment, run?: Run, replace = false) {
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
    saved,
    writing,
    current,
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
