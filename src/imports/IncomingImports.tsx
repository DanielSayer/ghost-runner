import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import * as Sharing from "expo-sharing";
import { useImport, useLibrary } from "../library/session";
import { hasDocuments, takeDocuments, watchDocuments } from "./incoming";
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
    let raw: Sharing.SharePayload[] | undefined;
    try {
      if (Platform.OS !== "web" && !isRunningInExpoGo())
        raw = Sharing.getSharedPayloads();
    } catch {
      /* An older binary still supports the picker. */
    }
    const signature = raw?.length ? JSON.stringify(raw) : undefined;
    if (raw?.length === 0) handledNative.current = undefined;
    const pending = signature !== handledNative.current ? (raw ?? []) : [];
    if (!pending.length && !hasDocuments()) return;

    processing.current = true;
    let accepted = false;
    void importRuns(async () => {
      accepted = true;
      const { sources, rejected } = await resolveSharedSources(
        takeDocuments(),
        pending,
        Sharing.getResolvedSharedPayloadsAsync,
        localSource,
      );
      const results = await readSources(sources, showProgress);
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
