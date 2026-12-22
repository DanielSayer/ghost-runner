import { useState } from "react";
import { View, TextInput, Keyboard } from "react-native";
import { Split } from "../engine/analysis";
import Slider from "@react-native-community/slider";
import { Run } from "../engine/race";
import { Button, T, Row, useTheme } from "../ui/theme";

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
  const [editing, edit] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <Button
        label="Select custom stretch"
        press={() => {
          edit(!editing);
          setFrom(String(Math.round(active.from)));
          setTo(String(Math.round(active.to)));
        }}
      >
        <T color={c.you}>
          {editing ? "Hide custom controls" : "Select custom stretch"}
        </T>
      </Button>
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
                    borderRadius: 8,
                    minHeight: 48,
                  }}
                />
              </View>
            ))}
          </Row>
          <Button
            label="Apply custom stretch"
            press={() => {
              const a = Number(from),
                b = Number(to);
              if (
                !from.trim() ||
                !to.trim() ||
                !Number.isFinite(a) ||
                !Number.isFinite(b) ||
                a < 0 ||
                b > Math.ceil(run.distance) ||
                b <= a
              ) {
                setError("Enter a start before the end, within the course.");
                return;
              }
              setError("");
              Keyboard.dismiss();
              custom(a, b);
            }}
          >
            <T color={c.you}>Apply stretch</T>
          </Button>
          {!!error && <T color={c.warning}>{error}</T>}
          <T size={12}>Start {Math.round(active.from)} m</T>
          <Slider
            accessibilityLabel="Stretch start"
            minimumValue={0}
            maximumValue={run.distance}
            step={1}
            value={active.from}
            onValueChange={(v) => {
              custom(Math.min(v, active.to - 1), active.to);
              setFrom(String(Math.round(Math.min(v, active.to - 1))));
              setTo(String(Math.round(active.to)));
            }}
            minimumTrackTintColor={c.you}
            thumbTintColor={c.you}
            style={{ height: 44 }}
          />
          <T size={12}>End {Math.round(active.to)} m</T>
          <Slider
            accessibilityLabel="Stretch end"
            minimumValue={0}
            maximumValue={run.distance}
            step={1}
            value={active.to}
            onValueChange={(v) => {
              custom(active.from, Math.max(active.from + 1, v));
              setFrom(String(Math.round(active.from)));
              setTo(String(Math.round(Math.max(active.from + 1, v))));
            }}
            minimumTrackTintColor={c.you}
            thumbTintColor={c.you}
            style={{ height: 44 }}
          />
        </>
      )}
    </View>
  );
}
