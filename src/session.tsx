import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
  ReactNode,
} from "react";
import { router } from "expo-router";
import { Run } from "./race";
import { batch, bookmark, restore, Pair, Outcome } from "./catalog";
import { CourseRecord, reconcile } from "./history";
import {
  pick,
  readRuns,
  saveRuns,
  readBookmark,
  saveBookmark,
  readCourses,
  saveCourses,
} from "./library";
import { Button, T, useTheme } from "./theme";

function useLibrary() {
  const [records, setRecords] = useState<CourseRecord[]>([]);
  const [courseId, setCourseId] = useState<string>();
  const [runs, store] = useState<Run[]>([]),
    [initialTime, setInitialTime] = useState(0),
    [pair, select] = useState<[Run, Run]>(),
    [message, say] = useState(""),
    [busy, wait] = useState(true),
    [failed, fail] = useState(false),
    [outcomes, report] = useState<Outcome[]>([]),
    [unsaved, warn] = useState(false);
  const elapsed = useRef(0),
    lastWrite = useRef(0);
  const groups = useMemo(
    () => reconcile(runs, records).groups,
    [runs, records],
  );
  const persist = useCallback((current?: Pair) => {
    lastWrite.current = Date.now();
    void saveBookmark(
      current ? bookmark(current, elapsed.current) : undefined,
    ).then(
      () => warn(false),
      () => warn(true),
    );
  }, []);
  const progress = useCallback(
    (time: number, paused: boolean) => {
      elapsed.current = time;
      if (paused || Date.now() - lastWrite.current >= 1000) persist(pair);
    },
    [pair, persist],
  );
  const load = useCallback(
    () =>
      readRuns()
        .then(async (saved) => {
          const history = reconcile(saved, await readCourses());
          await saveCourses(history.records);
          setRecords(history.records);
          try {
            const value = await readBookmark();
            const resume = restore(saved, value);
            if (resume) {
              elapsed.current = resume.time;
              setInitialTime(resume.time);
              select(resume.pair);
              router.navigate("/replay");
            } else if (value !== undefined) persist();
          } catch {
            say("Couldn’t restore the replay. Choose two runs to start again.");
          }
          store(saved);
        })
        .catch(() => fail(true))
        .finally(() => wait(false)),
    [persist],
  );
  useEffect(() => {
    void load();
  }, [load]);
  function start(a: Run, b: Run) {
    elapsed.current = 0;
    setInitialTime(0);
    select([a, b]);
    router.push("/replay");
    say("");
    report([]);
  }
  async function update(deleting?: Run) {
    if (busy) return;
    wait(true);
    say("");
    report([]);
    try {
      const files = deleting ? [] : await pick();
      if (!deleting && !files.length) return;
      const { runs: next, outcomes: results } = deleting
        ? { runs: runs.filter((r) => r !== deleting), outcomes: [] }
        : batch(runs, files);
      if (next !== runs) {
        try {
          const history = reconcile(next, records);
          await saveCourses(history.records);
          await saveRuns(next);
          setRecords(history.records);
        } catch {
          report(
            results.map((o) =>
              o.status === "Imported" || o.status === "Refreshed"
                ? { ...o, status: "Failed", error: "Not saved." }
                : o,
            ),
          );
          say("Couldn’t save changes. Check device storage and try again.");
          return;
        }
        store(next);
        if (pair) {
          const resumed = restore(next, bookmark(pair, elapsed.current));
          select(resumed?.pair);
          elapsed.current = resumed?.time ?? 0;
          persist(resumed?.pair);
        }
      }
      report(results);
    } catch {
      say("Couldn’t open the file picker. Try again.");
    } finally {
      wait(false);
    }
  }

  return {
    groups,
    courseId,
    openCourse: (id: string) => {
      setCourseId(id);
      router.push("/course");
    },
    rename: async (id: string, name: string) => {
      if (busy || failed) return false;
      wait(true);
      try {
        const next = records.map((r) =>
          r.id === id ? { ...r, name: name.trim().slice(0, 40) } : r,
        );
        await saveCourses(next);
        setRecords(next);
        return true;
      } catch {
        return false;
      } finally {
        wait(false);
      }
    },
    runs,
    initialTime,
    pair,
    select,
    message,
    busy,
    failed,
    outcomes,
    report,
    unsaved,
    persist,
    progress,
    start,
    update,
    retry: () => {
      wait(true);
      fail(false);
      void load();
    },
  };
}
const Session = createContext<ReturnType<typeof useLibrary> | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const value = useLibrary();
  return <Session.Provider value={value}>{children}</Session.Provider>;
}
export function useSession() {
  const value = useContext(Session);
  if (!value) throw Error("Missing session");
  return value;
}
export function SaveWarning() {
  const { unsaved, persist, pair } = useSession();
  const c = useTheme();
  return unsaved ? (
    <Button label="Retry saving progress" press={() => persist(pair)}>
      <T color={c.warning}>Replay progress was not saved. Tap to retry.</T>
    </Button>
  ) : null;
}
