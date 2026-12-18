import Storage from "@react-native-async-storage/async-storage";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { fit, gpx } from "./import";
import { Run } from "./race";
const key = "ghost-runs-v1";
export async function readRuns(): Promise<Run[]> {
  return JSON.parse((await Storage.getItem(key)) ?? "[]");
}
export async function saveRuns(runs: Run[]) {
  await Storage.setItem(key, JSON.stringify(runs));
}
export async function pick() {
  const result = await Picker.getDocumentAsync({
    multiple: true,
    // Read the picker-granted content URI directly in Android Expo Go.
    copyToCacheDirectory: Platform.OS !== "android",
    type: "*/*",
  });
  if (result.canceled) return [];
  return Promise.all(
    result.assets.map(async (asset) => {
      const name = asset.name.replace(/\.[^.]+$/, "");
      if (!/\.(fit|gpx)$/i.test(asset.name))
        throw Error("Choose GPX or FIT files.");
      const file = Platform.OS === "web" ? asset.file! : new File(asset.uri);
      return /\.fit$/i.test(asset.name)
        ? fit(name, new Uint8Array(await file.arrayBuffer()))
        : gpx(name, await file.text());
    }),
  );
}
