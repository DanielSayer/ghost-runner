import { router, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { installed } from "../../installed";
import { useLibrary } from "../../library/session";
import { checkForRuns, startAutoImport } from "./service";

const pause = 60_000;

/** Checks for runs whenever the app opens, and opens a tapped notification. */
export function AutoImport() {
  const { busy, failed } = useLibrary();
  const ready = !busy && !failed;
  const started = useRef(false);
  const last = useRef(0);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let active = true;
    void startAutoImport((pathname, id) =>
      router.push({ pathname, params: id ? { id } : {} } as Href),
    ).then(
      (cleanup) => {
        if (active) stop = cleanup;
        else cleanup();
      },
      () => {},
    );
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  useEffect(() => {
    if (!ready || !installed || started.current) return;
    started.current = true;
    last.current = Date.now();
    void checkForRuns("opened");
  }, [ready]);
  useEffect(() => {
    if (!installed) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !started.current) return;
      if (Date.now() - last.current < pause) return;
      last.current = Date.now();
      void checkForRuns("opened");
    });
    return () => sub.remove();
  }, []);
  return null;
}
