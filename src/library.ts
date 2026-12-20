import Storage from "@react-native-async-storage/async-storage";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { fit, gpx } from "./import";
import { Run } from "./race";
import { bookmark, decodeRuns, orderedWriter, Picked } from "./catalog";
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

export async function pick(): Promise<Picked[]> {
  const result = await Picker.getDocumentAsync({
    multiple: true,
    // Read the picker-granted content URI directly in Android Expo Go.
    copyToCacheDirectory: Platform.OS !== "android",
    type: "*/*",
  });
  if (result.canceled) return [];
  const files: Picked[] = [];
  for (const asset of result.assets) {
    const { name } = asset;
    if (!/\.(fit|gpx)$/i.test(name)) {
      files.push({ name, error: "Choose a GPX or FIT file." });
      continue;
    }
    try {
      const title = name.replace(/\.[^.]+$/, "");
      const file = Platform.OS === "web" ? asset.file! : new File(asset.uri);
      const run = /\.fit$/i.test(name)
        ? fit(title, new Uint8Array(await file.arrayBuffer()))
        : gpx(title, await file.text());
      files.push({ name, run });
    } catch (e) {
      const reason =
        e instanceof Error &&
        /^(Choose |Check GPS|Invalid |Could not decode)/.test(e.message)
          ? e.message
          : "Could not read this recording. Check the file and try again.";
      files.push({ name, error: reason });
    }
  }
  return files;
}
