import { orderedWriter } from "../settings/orderedWriter";
import Storage from "../settings/storage";
import { Run } from "../engine/race";
import { decodeRuns } from "./decodeRuns";
import { bookmark } from "./replayBookmark";
import { CourseRecord, decodeCourses, reconcile } from "./history";

const key = "ghost-runs-v1";
const replay = "ghost-replay-v1";
async function readCourses() {
  return decodeCourses(await Storage.getItem("ghost-courses-v1"));
}
export async function saveCourses(records: CourseRecord[]) {
  await Storage.setItem("ghost-courses-v1", JSON.stringify(records));
}
export async function readLibrary() {
  const runs = decodeRuns(await Storage.getItem(key));
  const records = await readCourses();
  const history = reconcile(runs, records);
  if (JSON.stringify(records) !== JSON.stringify(history.records))
    await saveCourses(history.records);
  return { runs, ...history };
}
export async function saveLibrary(runs: Run[], records: CourseRecord[]) {
  if (runs.some((r) => r.composite || r.target || r.effort))
    throw Error("A derived ghost is not a saved activity.");
  const history = reconcile(runs, records);
  const courses = JSON.stringify(history.records);
  // Most renames and deletions only change the run payload.
  if (courses === JSON.stringify(records))
    await Storage.setItem(key, JSON.stringify(runs));
  else await Storage.saveLibrary(JSON.stringify(runs), courses);
  return { runs, ...history };
}
export async function readBookmark() {
  const raw = await Storage.getItem(replay);
  return raw === null ? undefined : JSON.parse(raw);
}
export const saveBookmark = orderedWriter(
  (value: ReturnType<typeof bookmark> | undefined) =>
    value
      ? Storage.setItem(replay, JSON.stringify(value))
      : Storage.removeItem(replay),
);
