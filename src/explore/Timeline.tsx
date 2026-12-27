import { useEffect, useMemo, useState } from "react";
import { AppState, View } from "react-native";
import Slider from "@react-native-community/slider";
import { Play, Pause } from "lucide-react-native";
import { Button, Row, T, useTheme } from "../ui/theme";
import type { Palette } from "../ui/palettes";
import { useUnits } from "../ui/Appearance";
import { date, count } from "../library/runLabel";
import type { Atlas } from "./atlas";
import { progress, type Dates } from "./periods";

export function useTimeline(atlas: Atlas, enabled: boolean) {
  const total = atlas.tracks.size;
  const runs = useMemo(
    () => (atlas.order ? Array.from(atlas.tracks.keys()) : []),
    [atlas],
  );
  const [cursor, set] = useState<{
    atlas: Atlas;
    through: number;
    from?: number;
  }>({ atlas, through: total });
  const { through, from } = cursor;
  if (cursor.atlas !== atlas) set({ atlas, through: total });
  else if (from !== undefined && !enabled) set({ atlas, through });
  useEffect(() => {
    if (from === undefined || !enabled) return;
    const start = performance.now();
    const change = AppState.addEventListener("change", (state) => {
      if (state !== "active") set((c) => ({ ...c, from: undefined }));
    });
    const timer = setInterval(() => {
      const next = progress(total, from, performance.now() - start);
      set((c) =>
        c.from !== from || c.through === next
          ? c
          : { atlas, through: next, from: next === total ? undefined : from },
      );
    }, 160);
    return () => {
      clearInterval(timer);
      change.remove();
    };
  }, [atlas, total, from, enabled]);
  return {
    runs,
    through,
    play: from !== undefined,
    toggle: () => {
      const position = through >= total ? 1 : through;
      set({
        atlas,
        through: position,
        from: from === undefined ? position : undefined,
      });
    },
    scrub: (n: number) => set({ atlas, through: Math.round(n) }),
  };
}

export function Timeline({
  clock,
  ready,
}: {
  clock: ReturnType<typeof useTimeline>;
  ready: boolean;
}) {
  const c = useTheme(),
    u = useUnits();
  const { runs, through, play, toggle, scrub } = clock;
  const totals = useMemo(() => {
    const distances: number[] = [];
    let total = 0;
    for (const run of runs) {
      total += run.distance;
      distances.push(total);
    }
    return distances;
  }, [runs]);
  const n = runs.length;
  if (!n) return <T>No routes in this period.</T>;
  const Icon = play ? Pause : Play;
  return (
    <View
      style={{
        gap: 8,
        padding: 14,
        backgroundColor: c.panel,
        borderRadius: 20,
      }}
    >
      <Row style={{ gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T display size={21} fit>
            {date(runs[through - 1])}
          </T>
          <T fit>
            {count(through, "run")} · {u.distance(totals[through - 1], 1)}
          </T>
        </View>
        {n > 1 && (
          <Button
            label={play ? "Pause history" : "Play history"}
            disabled={!ready}
            press={toggle}
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: c.you,
              opacity: ready ? 1 : 0.4,
            }}
          >
            <Icon color={c.onAccent} size={23} />
          </Button>
        )}
      </Row>
      {n > 1 ? (
        <View>
          <Slider
            style={{ height: 44 }}
            accessibilityLabel="Run history"
            minimumValue={1}
            maximumValue={n}
            step={1}
            value={through}
            onSlidingStart={() => scrub(through)}
            onValueChange={scrub}
            minimumTrackTintColor={c.you}
            maximumTrackTintColor={c.line}
            thumbTintColor={c.you}
          />
          <Row>
            <T size={12} color={c.sub}>
              {date(runs[0])}
            </T>
            <T size={12} color={c.sub}>
              {date(runs[n - 1])}
            </T>
          </Row>
        </View>
      ) : (
        <T color={c.sub}>Choose a longer period to play more runs.</T>
      )}
    </View>
  );
}
export function Comparison({
  atlas,
  dates,
  palette,
}: {
  atlas: Atlas;
  dates: Dates;
  palette: Palette;
}) {
  const u = useUnits(),
    c = useTheme();
  const totals = useMemo(() => {
    const result = [
      { runs: 0, d: 0 },
      { runs: 0, d: 0 },
    ];
    for (const r of atlas.tracks.keys()) {
      const group = result[atlas.comparison?.has(r) ? 0 : 1];
      group.runs++;
      group.d += r.distance;
    }
    return result;
  }, [atlas]);
  return (
    <View
      style={{
        gap: 14,
        padding: 14,
        backgroundColor: c.panel,
        borderRadius: 20,
      }}
    >
      {totals.map(({ runs, d }, i) => (
        <Row key={i} style={{ gap: 12 }}>
          <View
            style={{
              backgroundColor: palette.bg,
              borderRadius: 14,
              width: 28,
              minHeight: 28,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <T weight="bold" color={i ? palette.you : palette.ghost}>
              {i ? "B" : "A"}
            </T>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <T fit weight="semi">
              {i ? dates.second?.label : dates.first.label}
            </T>
            <T color={c.sub}>{count(runs, "run")}</T>
          </View>
          <T display size={18}>
            {u.distance(d, 1)}
          </T>
        </Row>
      ))}
      <T size={13} color={c.sub}>
        Shared paths are approximate at this zoom.
      </T>
    </View>
  );
}
