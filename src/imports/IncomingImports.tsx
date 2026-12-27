import { useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";
import { installed } from "../installed";
import * as Sharing from "expo-sharing";
import { useImport, useLibrary } from "../library/session";
import {
  hasDocuments,
  takeDocuments,
  takeShareIntent,
  watchDocuments,
} from "./incoming";
import { localSource } from "./localFiles";
import { readSources } from "./importFiles";
import { resolveSharedSources } from "./sharedSources";

export function IncomingImports() {
  const { busy, failed } = useLibrary();
  const { importRuns, showProgress } = useImport();
  const [revision, refresh] = useState(0);
  const processing = useRef(false);
  const handledNative = useRef<string>(undefined);
  useEffect(() => {
    const change = () => refresh((n) => n + 1);
    const stop = watchDocuments(change);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") change();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (busy || failed || processing.current) return;
    const requested = takeShareIntent();
    let raw: Sharing.SharePayload[] | undefined;
    try {
      if (installed) raw = Sharing.getSharedPayloads();
    } catch {
      // Older binaries may lack the reader on every foreground event.
      if (requested)
        Alert.alert(
          "Could not read the share",
          "Save the file to your phone, then use Import runs and Choose files.",
        );
    }
    const signature = raw?.length ? JSON.stringify(raw) : undefined;
    if (raw?.length === 0) handledNative.current = undefined;
    const pending = signature !== handledNative.current ? (raw ?? []) : [];
    if (!pending.length && !hasDocuments()) return;

    processing.current = true;
    let accepted = false;
    void importRuns(async () => {
      accepted = true;
      const { sources, rejected, failures } = await resolveSharedSources(
        takeDocuments(),
        pending,
        Sharing.getResolvedSharedPayloadsAsync,
        localSource,
      );
      const results = await readSources(sources, showProgress);
      results.push(...failures);
      if (rejected)
        results.push({
          name: "Shared content",
          error:
            "Share an activity file, rather than a link or picture. Or save the FIT/GPX to Files and use Import.",
        });
      return results;
    }).finally(() => {
      if (accepted && pending.length) {
        handledNative.current = signature;
        try {
          if (JSON.stringify(Sharing.getSharedPayloads()) === signature)
            Sharing.clearSharedPayloads();
        } catch {
          /* The same native payload remains handled for this session. */
        }
      }
      processing.current = false;
      if (accepted) refresh((n) => n + 1);
    });
  }, [busy, failed, importRuns, revision, showProgress]);
  return null;
}
