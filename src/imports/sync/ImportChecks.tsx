import { useCallback, useEffect, useState } from "react";
import { Share, View } from "react-native";
import { installed } from "../../installed";
import { Action, Card, T, useTheme } from "../../ui/theme";
import { outcome, reason, type Check } from "./log";
import {
  autoImportOn,
  checkForRuns,
  recentChecks,
  sharedLog,
  testNotification,
} from "./service";

const shown = 8;

function when(at: number) {
  const time = new Date(at);
  const today = time.toDateString() === new Date().toDateString();
  return time.toLocaleString("en-AU", {
    ...(!today && { day: "numeric", month: "short" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Explains what automatic imports did, and tries again on request. */
export function ImportChecks() {
  const c = useTheme();
  const [on, setOn] = useState<boolean>();
  const [checks, setChecks] = useState<Check[]>([]);
  const [checking, setChecking] = useState(false);
  const [message, say] = useState("");
  const refresh = useCallback(
    () => void recentChecks().then(setChecks, () => {}),
    [],
  );
  useEffect(() => {
    if (!installed) return;
    void autoImportOn().then(setOn, () => setOn(false));
    refresh();
    // A check that started with the app can finish while this is on screen.
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [refresh]);
  async function check() {
    setChecking(true);
    await checkForRuns("manual").catch(() => false);
    setChecking(false);
    refresh();
  }
  if (!installed) return <T>Automatic imports need an installed build.</T>;
  return (
    <>
      <T display size={22}>
        Automatic imports
      </T>
      {on === false && <T color={c.sub}>Off. Turn them on in Connections.</T>}
      <Action
        kind="primary"
        label="Check now"
        text={checking ? "Checking…" : "Check now"}
        loading={checking}
        disabled={!on || checking}
        press={() => void check()}
      />
      <Action
        label="Send a test notification"
        press={() => {
          say("");
          void testNotification().then(
            (sent) =>
              say(
                sent ? "Sent." : "Notifications are off in Android settings.",
              ),
            (e) => say("Couldn’t send a notification. " + reason(e)),
          );
        }}
      />
      {!!message && <T color={c.sub}>{message}</T>}
      {checks.length > 0 && (
        <>
          <Card style={{ gap: 14 }}>
            <T weight="semi" size={16}>
              Recent checks
            </T>
            {checks.slice(0, shown).map((item) => (
              <View key={item.at} style={{ gap: 3 }}>
                <T weight="semi">
                  {when(item.at)} · {item.from} · {outcome(item)}
                </T>
                {item.notes.map((text, i) => (
                  <T key={i} color={c.sub} size={13}>
                    {text}
                  </T>
                ))}
              </View>
            ))}
          </Card>
          <Action
            label="Share log"
            press={() =>
              void sharedLog()
                .then((text) => Share.share({ message: text }))
                .catch(() => say("Couldn’t share the log."))
            }
          />
        </>
      )}
    </>
  );
}
