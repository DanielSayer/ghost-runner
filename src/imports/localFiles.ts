import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { localUri } from "./incoming";
import { readSources } from "./importFiles";
import type { Source } from "./sources";
import type { Picked } from "./importFiles";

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
  if (!localUri(uri))
    throw Error("Only local activity files can be imported.");
  const file = new File(uri);
  return {
    name: name || file.name,
    size: size ?? file.size,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  };
}
