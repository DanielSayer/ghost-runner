import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import * as Sharing from "expo-sharing";
import { useSession } from "../library/session";
import { hasDocuments, takeDocuments, watchDocuments } from "./incoming";
import { localSource } from "../library/storage";
import { readSources } from "./importFiles";

export function IncomingImports() {
  const session = useSession();
  const [revision, refresh] = useState(0);
  const processing = useRef(false);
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
    if (session.busy || session.failed || processing.current) return;
    const native = Platform.OS !== "web" && !isRunningInExpoGo();
    let raw: Sharing.SharePayload[] = [];
    try {
      if (native) raw = Sharing.getSharedPayloads();
    } catch {
      /* An older binary still supports the picker. */
    }
    if (!raw.length && !hasDocuments()) return;
    processing.current = true;
    const documents = takeDocuments();
    void session
      .update(undefined, async () => {
        const sources = documents.map((uri) => {
          try {
            return localSource(uri);
          } catch {
            return {
              name: "Shared file",
              read: async () => {
                throw Error("unreadable");
              },
            };
          }
        });
        const rejected = raw.filter(
          (p) =>
            p.shareType !== "file" || !/^(file|content):\/\//i.test(p.value),
        );
        // Never resolve web URLs: imports stay local and do not fetch shared links.
        if (raw.length && !rejected.length) {
          try {
            const resolved = await Sharing.getResolvedSharedPayloadsAsync();
            for (const p of resolved) {
              if (p.contentUri)
                sources.push(
                  localSource(
                    p.contentUri,
                    p.originalName ?? undefined,
                    p.contentSize ?? undefined,
                  ),
                );
            }
          } catch {
            rejected.push(...raw);
          }
        } else {
          // A mixed share can include a local file and a web link. Preserve the
          // file without asking the native resolver to fetch the web link.
          for (const payload of raw.filter((p) => !rejected.includes(p))) {
            try {
              sources.push(localSource(payload.value));
            } catch {
              rejected.push(payload);
            }
          }
        }
        const results = await readSources(sources, session.showProgress);
        if (rejected.length)
          results.push({
            name: "Shared content",
            error:
              "Share an activity file, rather than a link or picture. Or save the FIT/GPX to Files and use Import.",
          });
        return results;
      })
      .finally(() => {
        try {
          if (
            raw.length &&
            JSON.stringify(Sharing.getSharedPayloads()) === JSON.stringify(raw)
          )
            Sharing.clearSharedPayloads();
        } catch {
          /* Picker remains available. */
        }
        processing.current = false;
        refresh((n) => n + 1);
      });
  }, [session, revision]);
  return null;
}
