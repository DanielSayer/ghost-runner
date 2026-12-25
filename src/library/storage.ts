import { orderedWriter } from "../storage/orderedWriter";
import { keys, type banks } from "../storage/banks";
import { Run } from "../engine/recording";
import { decodeRuns } from "./decodeRuns";
import type { bookmark } from "./replayBookmark";
import { CourseRecord, decodeCourses, reconcile } from "./history";

export function libraryStorage(
  storage: Pick<
    ReturnType<typeof banks>,
    "getItem" | "setItem" | "removeItem" | "saveLibrary"
  >,
) {
  let persistedCourses: string | undefined;

  function requireRead() {
    if (persistedCourses === undefined)
      throw Error("Read the library before saving");
  }

  async function saveCourses(records: CourseRecord[]) {
    requireRead();
    const serialized = JSON.stringify(records);
    await storage.setItem(keys.courses, serialized);
    persistedCourses = serialized;
  }

  return {
    async readLibrary() {
      persistedCourses = undefined;
      const runs = decodeRuns(await storage.getItem(keys.runs));
      const records = decodeCourses(await storage.getItem(keys.courses));
      const history = reconcile(runs, records);
      persistedCourses = JSON.stringify(records);
      if (persistedCourses !== JSON.stringify(history.records))
        await saveCourses(history.records).catch(() => {});
      return { runs, ...history };
    },
    async saveLibrary(runs: Run[], records: CourseRecord[]) {
      requireRead();
      if (runs.some((r) => r.composite || r.target || r.effort))
        throw Error("A derived ghost is not a saved activity.");
      const history = reconcile(runs, records);
      const courses = JSON.stringify(history.records);
      const serialized = JSON.stringify(runs);
      if (courses === persistedCourses)
        await storage.setItem(keys.runs, serialized);
      else await storage.saveLibrary(serialized, courses);
      persistedCourses = courses;
      return { runs, ...history };
    },
    saveCourses,
    async readBookmark(): Promise<unknown> {
      const raw = await storage.getItem(keys.replay);
      return raw === null ? undefined : JSON.parse(raw);
    },
    saveBookmark: orderedWriter(
      (value: ReturnType<typeof bookmark> | undefined) =>
        value
          ? storage.setItem(keys.replay, JSON.stringify(value))
          : storage.removeItem(keys.replay),
    ),
  };
}
