import { useUnits } from "../ui/Appearance";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { type Run } from "../engine/recording";
import { clock } from "../engine/clock";
import { sectionClocks } from "../library/theoretical";
import { date, runLabel } from "../library/runLabel";
import { Reveal } from "../ui/motion";
import { T, useTheme } from "../ui/theme";

function sourceLabel(run: Run) {
  const label = runLabel(run);
  const day = date(run);
  return label === day ? day : `${label} · ${day}`;
}

export function TheoreticalDetails({
  sections,
}: {
  sections: NonNullable<Run["composite"]>["sections"];
}) {
  const [open, expand] = useState(false);
  const u = useUnits();
  const c = useTheme();
  const clocks = sectionClocks(sections);
  const count = new Set(sections.map((s) => s.run)).size;

  return (
    <View style={{ marginBottom: 10, gap: 8 }}>
      <T color={c.sub} size={12}>
        Composite, not a recorded run or prediction
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={
          open ? "Hide contributing sections" : "Show contributing sections"
        }
        onPress={() => expand(!open)}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <T weight="semi" color={c.ghost}>
          Combined from {count} {count === 1 ? "attempt" : "attempts"}{" "}
          {open ? "−" : "+"}
        </T>
      </Pressable>
      {open && (
        <Reveal style={{ gap: 10 }}>
          <T color={c.sub} size={12}>
            Shared route sections, usually 1 km, including the finish. Recorded
            pacing and elapsed pauses retained. GPS gaps or incomplete coverage
            excluded.
          </T>
          {sections.map((s, i) => {
            return (
              <View key={i} style={{ gap: 3 }}>
                <T size={13}>
                  {u.range(s, 2)} · {clock(clocks[i])}
                </T>
                <T size={12} color={c.sub}>
                  {sourceLabel(s.run)}
                  {s.ties.length > 1 ? " · Tied" : ""}
                </T>
                {s.ties.length > 1 && (
                  <T size={11} color={c.sub}>
                    Also tied: {s.ties.slice(1).map(sourceLabel).join("; ")}
                  </T>
                )}
              </View>
            );
          })}
          {sections.some((s) => !s.run.watchTime) && (
            <T size={12} color={c.sub}>
              Includes attempts timed from GPS fixes.
            </T>
          )}
        </Reveal>
      )}
    </View>
  );
}
