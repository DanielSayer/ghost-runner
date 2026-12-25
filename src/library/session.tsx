import {
  createContext,
  memo,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type Context,
  type ReactNode,
} from "react";
import { useUnits } from "../ui/Appearance";
import { useTargets } from "../target/useTargets";
import { useSegments } from "../segments/useSegments";
import { hasDocuments } from "../imports/incoming";
import { getSharedPayloads } from "expo-sharing";
import { router } from "expo-router";
import type { Run } from "../engine/recording";
import type { Pair, Outcome } from "./catalog";
import { bookmark, restore, unavailableReplay } from "./replayBookmark";
import { pick } from "../imports/localFiles";
import { hasSkippedFiles } from "../imports/results";
import Storage from "../storage/storage";
import { libraryStorage } from "./storage";
import { createLibraryStore, type ImportReader } from "./libraryStore";
import { Button, T, useTheme } from "../ui/theme";

type Store = ReturnType<typeof createLibraryStore>;
type Collection = ReturnType<Store["snapshot"]>["library"];

const Library = createContext<{
  runs: Run[];
  groups: Collection["groups"];
  busy: boolean;
  failed: boolean;
  retry: Store["load"];
  editRun: Store["editRun"];
  editCourse: Store["editCourse"];
} | null>(null);
const Import = createContext<{
  importRuns: Store["importRuns"];
  importProgress: string;
  showProgress: (message: string) => void;
} | null>(null);
const Results = createContext<{
  outcomes: Outcome[];
  report: (outcomes: Outcome[]) => void;
  message: string;
} | null>(null);
const Replay = createContext<{
  pair?: Pair;
  select: (pair: Pair) => void;
  initialTime: number;
  unsaved: boolean;
  persist: (pair?: Pair) => void;
  progress: (time: number, paused: boolean) => void;
} | null>(null);
const Navigation = createContext<{
  start: (a: Run, b: Run) => void;
  openCourse: (id: string, target?: boolean) => void;
} | null>(null);
const Course = createContext<{ courseId?: string; showTarget: boolean } | null>(
  null,
);
const Segments = createContext<ReturnType<typeof useSegments> | null>(null);
const Targets = createContext<ReturnType<typeof useTargets> | null>(null);

function useRequired<T>(context: Context<T | null>) {
  const value = useContext(context);
  if (value === null) throw Error("Missing session provider");
  return value;
}

export const useLibrary = () => useRequired(Library);
export const useImport = () => useRequired(Import);
export const useResults = () => useRequired(Results);
export const useReplay = () => useRequired(Replay);
export const useSessionNavigation = () => useRequired(Navigation);
export const useSelectedCourse = () => useRequired(Course);
export const useSessionSegments = () => useRequired(Segments);
export const useSessionTargets = () => useRequired(Targets);

const SegmentProvider = memo(function SegmentProvider({
  runs,
  children,
}: {
  runs: Run[];
  children: ReactNode;
}) {
  const segments = useSegments(runs);
  return <Segments.Provider value={segments}>{children}</Segments.Provider>;
});

const TargetProvider = memo(function TargetProvider({
  children,
}: {
  children: ReactNode;
}) {
  const targets = useTargets();
  return <Targets.Provider value={targets}>{children}</Targets.Provider>;
});

function hasIncoming() {
  if (hasDocuments()) return true;
  try {
    return getSharedPayloads().length > 0;
  } catch {
    return false;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [storage] = useState(() => libraryStorage(Storage));
  const [importProgress, showProgress] = useState("");
  const [message, say] = useState("");
  const [outcomes, report] = useState<Outcome[]>([]);
  const readImport = useCallback((reader: ImportReader) => {
    say("");
    report([]);
    return reader();
  }, []);
  const [store] = useState(() =>
    createLibraryStore(storage, () => readImport(() => pick(showProgress))),
  );
  const {
    library: { runs, groups: courses },
    busy,
    failed,
  } = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  const [courseId, setCourseId] = useState<string>();
  const [showTarget, setShowTarget] = useState(false);
  const [initialTime, setInitialTime] = useState(0);
  const [pair, select] = useState<Pair>();
  const [unsaved, warn] = useState(false);
  const elapsed = useRef(0);
  const lastWrite = useRef(0);
  const replayRuns = useRef<Run[]>(undefined);
  const restoreOnLaunch = useRef(true);
  const incomingAtLaunch = useRef(false);

  const retry = useCallback(() => {
    if (!replayRuns.current) incomingAtLaunch.current = hasIncoming();
    return store.load();
  }, [store]);
  const { scale } = useUnits();
  const groups = useMemo(
    () =>
      courses.map((g) =>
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
    [courses, scale],
  );
  const persist = useCallback(
    (current?: Pair) => {
      lastWrite.current = Date.now();
      void storage
        .saveBookmark(current ? bookmark(current, elapsed.current) : undefined)
        .then(
          () => warn(false),
          () => warn(true),
        );
    },
    [storage],
  );
  const progress = useCallback(
    (time: number, paused: boolean) => {
      elapsed.current = time;
      if (paused || Date.now() - lastWrite.current >= 1000) persist(pair);
    },
    [pair, persist],
  );

  useEffect(() => {
    restoreOnLaunch.current = true;
    void retry();
    return () => {
      restoreOnLaunch.current = false;
    };
  }, [retry]);

  // A replay failure is independent of the outcome of loading or saving runs.
  useEffect(() => {
    if (busy || failed || replayRuns.current === runs) return;
    const previous = replayRuns.current;
    replayRuns.current = runs;
    if (!previous) {
      const incoming =
        incomingAtLaunch.current || hasIncoming() || store.snapshot().busy;
      void storage
        .readBookmark()
        .then((value) => {
          if (
            !restoreOnLaunch.current ||
            store.snapshot().library.runs !== runs
          )
            return;
          const resumed = restore(runs, value);
          if (resumed && !incoming && !hasIncoming()) {
            elapsed.current = resumed.time;
            setInitialTime(resumed.time);
            select(resumed.pair);
            router.navigate("/replay");
          } else if (!resumed && value !== undefined) {
            persist();
            say(unavailableReplay(value));
          }
        })
        .catch(() => {
          if (restoreOnLaunch.current && store.snapshot().library.runs === runs)
            say("Couldn’t restore the replay. Choose two runs to start again.");
        });
      return;
    }
    if (!pair) return;
    try {
      const value = bookmark(pair, elapsed.current);
      const resumed = restore(runs, value);
      select(resumed?.pair);
      if (!resumed) say(unavailableReplay(value, true));
      setInitialTime(resumed?.time ?? 0);
      elapsed.current = resumed?.time ?? 0;
      persist(resumed?.pair);
    } catch {
      select(undefined);
      setInitialTime(0);
      elapsed.current = 0;
      persist();
      say("Couldn’t restore the replay. Choose two runs to start again.");
    }
  }, [busy, failed, pair, persist, runs, storage, store]);

  const importRuns = useCallback(
    async (reader?: ImportReader) => {
      const result = await store.importRuns(
        reader ? () => readImport(reader) : undefined,
      );
      if (result.status === "busy") return result;
      showProgress("");
      if ("outcomes" in result) report(result.outcomes);
      if (result.status === "failed") {
        if (result.step === "save")
          say("Couldn’t save changes. Check device storage and try again.");
        else if (result.step === "process")
          say("Couldn’t process the activities. Try importing again.");
        else
          say(
            reader
              ? "Couldn’t read the shared activity. Save it to Files or Downloads, then use Import."
              : "Couldn’t open the file picker. Try again.",
          );
      }
      return result;
    },
    [readImport, store],
  );

  const editRun = useCallback(
    (edit: Parameters<Store["editRun"]>[0]) => {
      const { busy, failed } = store.snapshot();
      if (!busy && !failed) {
        say("");
        report([]);
      }
      return store.editRun(edit);
    },
    [store],
  );

  const library = useMemo(
    () => ({
      runs,
      groups,
      busy,
      failed,
      retry,
      editRun,
      editCourse: store.editCourse,
    }),
    [runs, groups, busy, failed, retry, editRun, store],
  );
  const importing = useMemo(
    () => ({ importRuns, importProgress, showProgress }),
    [importRuns, importProgress],
  );
  const results = useMemo(
    () => ({ outcomes, report, message }),
    [outcomes, message],
  );
  const replay = useMemo(
    () => ({
      pair,
      select,
      initialTime,
      unsaved,
      persist,
      progress,
    }),
    [pair, initialTime, unsaved, persist, progress],
  );
  const course = useMemo(
    () => ({ courseId, showTarget }),
    [courseId, showTarget],
  );
  const navigation = useMemo(
    () => ({
      start(a: Run, b: Run) {
        restoreOnLaunch.current = false;
        replayRuns.current = store.snapshot().library.runs;
        elapsed.current = 0;
        setInitialTime(0);
        select([a, b]);
        router.push("/replay");
        say("");
        report((previous) => (hasSkippedFiles(previous) ? previous : []));
      },
      openCourse(id: string, target = false) {
        setShowTarget(target);
        setCourseId(id);
        router.push("/course");
      },
    }),
    [store],
  );

  return (
    <Library.Provider value={library}>
      <Navigation.Provider value={navigation}>
        <Course.Provider value={course}>
          <Replay.Provider value={replay}>
            <Results.Provider value={results}>
              <Import.Provider value={importing}>
                <TargetProvider>
                  <SegmentProvider runs={runs}>{children}</SegmentProvider>
                </TargetProvider>
              </Import.Provider>
            </Results.Provider>
          </Replay.Provider>
        </Course.Provider>
      </Navigation.Provider>
    </Library.Provider>
  );
}

export function SaveWarning() {
  const { unsaved, persist, pair } = useReplay();
  const c = useTheme();
  return unsaved ? (
    <Button label="Retry saving progress" press={() => persist(pair)}>
      <T color={c.warning}>Replay progress was not saved. Tap to retry.</T>
    </Button>
  ) : null;
}
