import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Share, Switch } from "react-native";
import { Action, Card, Row, T, useTheme } from "../../ui/theme";
import type { ActivityProvider } from "../activityProvider";
import type { Check } from "./log";
import {
  autoImport,
  checkForRuns,
  lastCheck,
  notificationsAllowed,
  setAutoImport,
  sharedLog,
} from "./service";

function checkLabel({ at, took, ok, waiting }: Check) {
  const time = new Date(at);
  const today = time.toDateString() === new Date().toDateString();
  const label = time.toLocaleString("en-AU", {
    ...(!today && { day: "numeric", month: "short" }),
    hour: "numeric",
    minute: "2-digit",
  });
  if (took === undefined) return "Checking since " + label;
  if (!ok) return "Check failed " + label;
  return `Checked ${label}${waiting ? " · will retry a run" : ""}`;
}

export function AutoImportSwitch({ provider }: { provider: ActivityProvider }) {
  const c = useTheme();
  const [on, set] = useState<boolean>();
  const [allowed, allow] = useState(true);
  const [error, fail] = useState(false);
  const [last, show] = useState<Check>();
  const refresh = useCallback(() => void lastCheck().then(show, () => {}), []);
  useEffect(() => {
    refresh();
    // A check that started with the app finishes while this is on screen.
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    let active = true;
    const checkPermission = () =>
      void notificationsAllowed().then(
        (value) => active && allow(value),
        () => {},
      );
    void autoImport(provider).then(
      (value) => active && set(value),
      () => active && set(false),
    );
    checkPermission();
    // Notifications may have been allowed in system settings meanwhile.
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") checkPermission();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [provider]);
  async function change(next: boolean) {
    set(next);
    fail(false);
    try {
      await setAutoImport(provider, next);
      allow(await notificationsAllowed().catch(() => true));
      if (next) void checkForRuns("switch").then(refresh);
    } catch {
      set(!next);
      fail(true);
    }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Row style={{ gap: 12 }}>
        <T weight="semi" size={16} style={{ flex: 1 }}>
          Import new runs automatically
        </T>
        <Switch
          accessibilityLabel="Import new runs automatically"
          disabled={on === undefined}
          value={on ?? false}
          onValueChange={(next) => void change(next)}
          trackColor={{ true: c.you, false: c.line }}
          thumbColor={on ? c.onAccent : c.sub}
        />
      </Row>
      {on && !allowed && (
        <Row style={{ gap: 8 }}>
          <T color={c.sub} size={13} style={{ flex: 1 }}>
            Notifications are off. Runs still import.
          </T>
          <Action
            kind="plain"
            label="Turn on notifications"
            text="Turn on"
            press={() => void Linking.openSettings()}
          />
        </Row>
      )}
      {on && last && (
        <Row style={{ gap: 8 }}>
          <T color={c.sub} size={13} style={{ flex: 1 }}>
            {checkLabel(last)}
          </T>
          <Action
            kind="plain"
            label="Share import log"
            text="Share log"
            press={() =>
              void sharedLog()
                .then((message) => Share.share({ message }))
                .catch(() => {})
            }
          />
        </Row>
      )}
      {error && <T color={c.warning}>Couldn’t save this. Try again.</T>}
    </Card>
  );
}
