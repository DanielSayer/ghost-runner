import { orderedWriter } from "../settings/orderedWriter";
import Storage from "../settings/storage";
import { Run } from "../engine/race";
import { decodeRuns } from "./catalog";
import { bookmark } from "./replayBookmark";
import { CourseRecord, decodeCourses } from "./history";

const key = "ghost-runs-v1";
const replay = "ghost-replay-v1";
export async function readCourses() {
  return decodeCourses(await Storage.getItem("ghost-courses-v1"));
}
export async function saveCourses(records: CourseRecord[]) {
  await Storage.setItem("ghost-courses-v1", JSON.stringify(records));
}
export async function readRuns() {
  return decodeRuns(await Storage.getItem(key));
}
export async function saveRuns(runs: Run[]) {
  if (runs.some((r) => r.composite || r.target || r.effort))
    throw Error("A derived ghost is not a saved activity.");
  await Storage.setItem(key, JSON.stringify(runs));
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
