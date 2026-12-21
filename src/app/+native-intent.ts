import { receiveDocument, notifyIncoming } from "../incoming";
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  if (receiveDocument(path)) return "/";
  try {
    if (new URL(path).hostname === "expo-sharing") {
      notifyIncoming();
      return "/";
    }
  } catch {
    /* Router handles relative paths. */
  }
  return path;
}
