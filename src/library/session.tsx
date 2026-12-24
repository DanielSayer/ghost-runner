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
import { useUnits } from "../ui/Appearance";
import { useTargets } from "../target/useTargets";
import { useSegments } from "../segments/useSegments";
import { hasDocuments } from "../imports/incoming";
import { getSharedPayloads } from "expo-sharing";
import { router } from "expo-router";
import { Run } from "../engine/race";
import { batch, Pair, Outcome, editRun, RunEdit } from "./catalog";
import { bookmark, restore } from "./replayBookmark";
import { CourseRecord, reconcile } from "./history";
import { pick } from "../imports/localFiles";
import { hasSkippedFiles } from "../imports/results";
import {
  readRuns,
  saveRuns,
  readBookmark,
  saveBookmark,
  readCourses,
  saveCourses,
} from "./storage";
import { Button, T, useTheme } from "../ui/theme";

function useLibrary() {
  const [records, setRecords] = useState<CourseRecord[]>([]);
  const targets = useTargets();
  const [showTarget, setShowTarget] = useState(false);
  const [courseId, setCourseId] = useState<string>();
  const [runs, store] = useState<Run[]>([]),
    [initialTime, setInitialTime] = useState(0),
    [pair, select] = useState<[Run, Run]>(),
    [message, say] = useState(""),
    [busy, wait] = useState(true),
    [failed, fail] = useState(false),
    [outcomes, report] = useState<Outcome[]>([]),
    [importProgress, showProgress] = useState(""),
    [unsaved, warn] = useState(false);
  const updating = useRef(false);
  const segments = useSegments(runs);
  const elapsed = useRef(0),
    lastWrite = useRef(0);
  const { scale } = useUnits();
  const groups = useMemo(
    () =>
      reconcile(runs, records).groups.map((g) =>
        g.named || scale === 1000
          ? g
          : {
              ...g,
              name: g.name.replace(
                /^([0-9.]+) km course$/,
                (_, n) =>
                  ((Number(n) * 1000) / scale).toFixed(2) + " mi course",
              ),
            },
      ),
    [runs, records, scale],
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
            let incoming = hasDocuments();
            try {
              incoming ||= getSharedPayloads().length > 0;
            } catch {
              /* Older Expo Go uses the picker. */
            }
            if (resume && !incoming) {
              elapsed.current = resume.time;
              setInitialTime(resume.time);
              select(resume.pair);
              router.navigate("/replay");
            } else if (!resume && value !== undefined) {
              persist();
              if (value?.ghost === "segment-v1")
                say("Segment replay unavailable. Choose two efforts again.");
              if (value?.ghost === "target-v1")
                say("Target replay unavailable. Choose another saved attempt.");
              if (value?.ghost === "theoretical-v2")
                say(
                  "Saved runs changed. Choose a theoretical best replay again.",
                );
            }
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
    // A replay can start before the runner has seen any failed imports.
    if (!hasSkippedFiles(outcomes)) report([]);
  }
  async function update(
    edit?: RunEdit,
    incoming?: () => Promise<import("./catalog").Picked[]>,
  ) {
    if (busy || failed || updating.current) return;
    updating.current = true;
    wait(true);
    say("");
    report([]);
    try {
      const files = edit
        ? []
        : await (incoming ? incoming() : pick(showProgress));
      if (!edit && !files.length) return "cancelled" as const;
      const { runs: next, outcomes: results } = edit
        ? { runs: editRun(runs, edit), outcomes: [] }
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
          if (!resumed && pair[0].effort)
            say("A recording changed. Choose two segment efforts again.");
          setInitialTime(resumed?.time ?? 0);
          if (!resumed && pair[1].target)
            say("Target replay unavailable. Choose another saved attempt.");
          if (!resumed && pair[1].composite)
            say("Saved runs changed. Choose a theoretical best replay again.");
          elapsed.current = resumed?.time ?? 0;
          persist(resumed?.pair);
        }
      }
      report(results);
      return next !== runs;
    } catch {
      say(
        incoming
          ? "Couldn’t read the shared activity. Save it to Files or Downloads, then use Import."
          : "Couldn’t open the file picker. Try again.",
      );
    } finally {
      updating.current = false;
      showProgress("");
      wait(false);
    }
  }

  return {
    segments,
    groups,
    importProgress,
    showProgress,
    courseId,
    targets,
    showTarget,
    openCourse: (id: string, target = false) => {
      setShowTarget(target);
      setCourseId(id);
      router.push("/course");
    },
    editCourse: async (
      id: string,
      change: { name: string } | { favourite: boolean },
    ) => {
      if (busy || failed) return false;
      wait(true);
      try {
        const next = records.map((r) =>
          r.id === id
            ? {
                ...r,
                ...("name" in change
                  ? { name: change.name.trim().slice(0, 40) }
                  : change),
              }
            : r,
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
