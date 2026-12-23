import Storage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { Action, Row, T, useTheme } from "../ui/theme";
import { zoneLimits } from "./zoneTimes";

const key = "ghost-zone-starts-v1";

export function ZoneSettings({
  limits,
  change,
}: {
  limits?: number[];
  change: (limits?: number[]) => void;
}) {
  const c = useTheme();
  const [editing, edit] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [saving, save] = useState(false);
  useEffect(() => {
    let active = true;
    Storage.getItem(key)
      .then((raw) => {
        if (active && raw) change(zoneLimits(raw));
      })
      .catch(() => {
        if (active) setError("Could not read saved zones.");
      });
    return () => {
      active = false;
    };
  }, [change]);
  async function submit(clear = false) {
    const next = clear ? undefined : zoneLimits(text);
    if (!clear && !next)
      return setError("Enter 2–10 increasing values from 20 to 250 bpm.");
    save(true);
    try {
      if (clear) await Storage.removeItem(key);
      else await Storage.setItem(key, text);
      change(next);
      edit(false);
      setError("");
    } catch {
      setError("Could not save zones. Please try again.");
    } finally {
      save(false);
    }
  }
  return (
    <View style={{ gap: 6 }}>
      {editing ? (
        <>
          <T weight="semi">Zone starts (bpm)</T>
          <T color={c.sub} size={13}>
            Enter the lowest bpm in each zone, starting with Zone 1. Separate
            with spaces. Applies to all runs without recorded zones.
          </T>
          <TextInput
            accessibilityLabel="Zone starts in beats per minute"
            placeholder="e.g. 100 120 140 160 180"
            placeholderTextColor={c.sub}
            value={text}
            onChangeText={setText}
            editable={!saving}
            autoCorrect={false}
            maxLength={60}
            style={{
              backgroundColor: c.bg,
              color: c.ink,
              padding: 12,
              borderRadius: 10,
              fontSize: 16,
            }}
          />
          <Row>
            <Action
              label="Cancel"
              kind="plain"
              disabled={saving}
              press={() => {
                edit(false);
                setError("");
              }}
            />
            {limits && (
              <Action
                label="Clear"
                kind="plain"
                disabled={saving}
                press={() => submit(true)}
              />
            )}
            <Action
              label="Save zones"
              disabled={saving}
              press={() => submit()}
            />
          </Row>
        </>
      ) : (
        <Row style={{ gap: 8 }}>
          <T size={13} color={c.sub} style={{ flex: 1 }}>
            {limits
              ? "Estimated from recorded samples"
              : "No zones in this file"}
          </T>
          <Action
            kind="plain"
            label={limits ? "Edit zones" : "Set zones"}
            press={() => {
              setText(limits?.map((n) => n + 1).join(" ") ?? "");
              edit(true);
            }}
          />
        </Row>
      )}
      {!!error && <T color={c.warning}>{error}</T>}
    </View>
  );
}
