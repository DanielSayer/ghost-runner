import {
  createContext,
  memo,
  useContext,
  useState,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type Context,
  type ReactNode,
} from "react";
import { useUnits } from "../ui/Appearance";
import { useTargets } from "../target/useTargets";
import { useSegments } from "../segments/useSegments";
import { router } from "expo-router";
import type { Run } from "../engine/recording";
import type { Outcome } from "./catalog";
import { pick } from "../imports/localFiles";
import { hasSkippedFiles } from "../imports/results";
import Storage from "../storage/storage";
import { libraryStorage } from "./storage";
import { createLibraryStore, type ImportReader } from "./libraryStore";
import { Button, T, useTheme } from "../ui/theme";

import { displayCourseName } from "./courseName";
import { useReplaySession } from "./useReplaySession";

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
const Replay = createContext<
  ReturnType<typeof useReplaySession>["replay"] | null
>(null);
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
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.snapshot,
    store.snapshot,
  );
  const {
    library: { runs, groups: courses },
    busy,
    failed,
  } = snapshot;
  const [courseId, setCourseId] = useState<string>();
  const [showTarget, setShowTarget] = useState(false);
  const { replay, retry, start } = useReplaySession(
    store,
    snapshot,
    storage,
    say,
  );
  const { scale } = useUnits();
  const groups = useMemo(
    () =>
      courses.map((group) => {
        const name = displayCourseName(group.name, group.named, scale);
        return name === group.name ? group : { ...group, name };
      }),
    [courses, scale],
  );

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
  const course = useMemo(
    () => ({ courseId, showTarget }),
    [courseId, showTarget],
  );
  const navigation = useMemo(
    () => ({
      start(a: Run, b: Run) {
        start(a, b);
        say("");
        report((previous) => (hasSkippedFiles(previous) ? previous : []));
      },
      openCourse(id: string, target = false) {
        setShowTarget(target);
        setCourseId(id);
        router.push("/course");
      },
    }),
    [start],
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
