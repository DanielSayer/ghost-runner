import { prepareMatches, type MatchStorage } from "./matches";
import { keys, type banks } from "../storage/banks";
import { Run } from "../engine/recording";
import { emptyGear, validateGear, type Gear } from "../gear/gear";
import { decodeRuns } from "./decodeRuns";
import { CourseRecord, decodeCourses, reconcile } from "./history";

export function libraryStorage(
  storage: Pick<
    ReturnType<typeof banks>,
    "getItem" | "setItem" | "saveLibrary"
  > & { matchStorage?: MatchStorage },
) {
  let persistedCourses: string | undefined;
  let persistedGear = emptyGear;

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
      const raw = await storage.getItem(keys.gear);
      const gear: unknown = raw === null ? emptyGear : JSON.parse(raw);
      validateGear(gear, runs);
      persistedGear = gear;
      const matches =
        storage.matchStorage &&
        (await prepareMatches(runs, storage.matchStorage));
      const history = reconcile(runs, records);
      persistedCourses = JSON.stringify(records);
      if (persistedCourses !== JSON.stringify(history.records))
        await saveCourses(history.records).catch(() => {});
      await matches?.persist();
      return { runs, gear, ...history };
    },
    async saveGear(gear: Gear, runs: Run[]) {
      requireRead();
      validateGear(gear, runs);
      await storage.setItem(keys.gear, JSON.stringify(gear));
      persistedGear = gear;
    },
    async saveLibrary(
      runs: Run[],
      records: CourseRecord[],
      gear = persistedGear,
    ) {
      requireRead();
      if (runs.some((r) => r.composite || r.target || r.effort))
        throw Error("A derived ghost is not a saved activity.");
      const matches =
        storage.matchStorage &&
        (await prepareMatches(runs, storage.matchStorage));
      const history = reconcile(runs, records);
      const courses = JSON.stringify(history.records);
      const serialized = JSON.stringify(runs);
      if (courses === persistedCourses && gear === persistedGear)
        await storage.setItem(keys.runs, serialized);
      else {
        validateGear(gear, runs);
        await storage.saveLibrary(serialized, courses, JSON.stringify(gear));
      }
      persistedGear = gear;
      persistedCourses = courses;
      await matches?.persist();
      return { runs, gear, ...history };
    },
    saveCourses,
  };
}
