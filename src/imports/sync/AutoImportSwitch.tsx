import { useEffect, useState } from "react";
import { AppState, Linking, Switch, View } from "react-native";
import { Action, Card, Row, T, useTheme } from "../../ui/theme";
import type { ActivityProvider } from "../activityProvider";
import {
  autoImport,
  checkForRuns,
  notificationsAllowed,
  setAutoImport,
} from "./service";

export function AutoImportSwitch({ provider }: { provider: ActivityProvider }) {
  const c = useTheme();
  const [on, set] = useState<boolean>();
  const [allowed, allow] = useState(true);
  const [error, fail] = useState(false);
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
      if (next) void checkForRuns();
    } catch {
      set(!next);
      fail(true);
    }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Row style={{ gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T weight="semi" size={16}>
            Import new runs automatically
          </T>
          <T color={c.sub} size={13}>
            Checks in the background and when you open the app. Android chooses
            the timing, usually every 15 minutes or more.
          </T>
        </View>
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
      {error && <T color={c.warning}>Couldn’t save this. Try again.</T>}
    </Card>
  );
}
