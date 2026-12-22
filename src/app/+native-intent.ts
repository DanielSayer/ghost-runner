import { receiveDocument, notifyIncoming } from "../imports/incoming";
import { finish } from "../imports/coros/corosCallback";
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  if (path === finish) return null;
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
