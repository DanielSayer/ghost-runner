import { useState } from "react";
import { View, TextInput, Keyboard } from "react-native";
import { Split } from "../engine/analysis";
import { customBounds } from "./customBounds";
import Slider from "@react-native-community/slider";
import { type Run } from "../engine/recording";
import { Action, T, Row, useTheme } from "../ui/theme";

export function CustomStretch({
  active,
  run,
  custom,
}: {
  active: Split;
  run: Run;
  custom: (a: number, b: number) => void;
}) {
  const c = useTheme();
  const slider = {
    minimumValue: 0,
    maximumValue: run.distance,
    step: 1,
    minimumTrackTintColor: c.you,
    thumbTintColor: c.you,
    style: { height: 44 },
  };
  const [editing, edit] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <Action
        label="Select custom stretch"
        text={editing ? "Hide custom controls" : "Select custom stretch"}
        press={() => {
          edit(!editing);
          setFrom(String(Math.round(active.from)));
          setTo(String(Math.round(active.to)));
        }}
      />
      {editing && (
        <>
          <T size={12} color={c.sub}>
            Enter course metres or adjust the endpoints.
          </T>
          <Row style={{ gap: 12, alignItems: "flex-end" }}>
            {[
              { value: from, setter: setFrom, label: "Start metres" },
              { value: to, setter: setTo, label: "End metres" },
            ].map(({ value, setter, label }) => (
              <View key={label} style={{ flex: 1, gap: 4 }}>
                <T size={12} color={c.sub}>
                  {label}
                </T>
                <TextInput
                  keyboardAppearance={c.dark ? "dark" : "light"}
                  selectionColor={c.you}
                  accessibilityLabel={label}
                  keyboardType="decimal-pad"
                  value={value}
                  onChangeText={setter}
                  style={{
                    color: c.ink,
                    backgroundColor: c.bg,
                    padding: 12,
                    borderRadius: 14,
                    fontFamily: c.body,
                    minHeight: 48,
                  }}
                />
              </View>
            ))}
          </Row>
          <Action
            kind="ghost"
            text="Apply stretch"
            label="Apply custom stretch"
            press={() => {
              const bounds = customBounds(from, to, run.distance);
              if (!bounds) {
                setError("Enter a start before the end, within the course.");
                return;
              }
              setError("");
              Keyboard.dismiss();
              custom(bounds.from, bounds.to);
            }}
          />
          {!!error && <T color={c.warning}>{error}</T>}
          <T size={12}>Start {Math.round(active.from)} m</T>
          <Slider
            accessibilityLabel="Stretch start"
            {...slider}
            value={active.from}
            onValueChange={(v) => {
              const start = Math.max(0, Math.min(v, active.to - 1));
              custom(start, active.to);
              setFrom(String(Math.round(start)));
              setTo(String(Math.round(active.to)));
            }}
          />
          <T size={12}>End {Math.round(active.to)} m</T>
          <Slider
            accessibilityLabel="Stretch end"
            {...slider}
            value={active.to}
            onValueChange={(v) => {
              const end = Math.min(run.distance, Math.max(active.from + 1, v));
              custom(active.from, end);
              setFrom(String(Math.round(active.from)));
              setTo(String(Math.round(end)));
            }}
          />
        </>
      )}
    </View>
  );
}
