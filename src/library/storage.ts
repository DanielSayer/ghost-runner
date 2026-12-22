import Storage from "@react-native-async-storage/async-storage";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { readSources } from "../imports/importFiles";
import type { Source } from "../imports/importFiles";
import { Run } from "../engine/race";
import { decodeRuns, orderedWriter, Picked } from "./catalog";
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
  if (runs.some((r) => r.composite))
    throw Error("A theoretical ghost is not a saved activity.");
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

export async function pick(
  progress?: (message: string) => void,
): Promise<Picked[]> {
  const result = await Picker.getDocumentAsync({
    multiple: true,
    // Read the picker-granted content URI directly in Android Expo Go.
    copyToCacheDirectory: Platform.OS !== "android",
    type: "*/*",
  });
  if (result.canceled) return [];
  return readSources(
    result.assets.map((asset) => ({
      name: asset.name,
      size: asset.size,
      read: async () =>
        new Uint8Array(
          await (
            Platform.OS === "web" ? asset.file! : new File(asset.uri)
          ).arrayBuffer(),
        ),
    })),
    progress,
  );
}
export function localSource(uri: string, name?: string, size?: number): Source {
  if (!/^(file|content):\/\//i.test(uri))
    throw Error("Only local activity files can be imported.");
  const file = new File(uri);
  return {
    name: name || file.name,
    size: size ?? file.size,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  };
}
