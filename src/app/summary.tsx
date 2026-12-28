import { useUnits } from "../ui/Appearance";
import { RunExport } from "../settings/DataSettings";
import { CourseResult } from "../summary/CourseResultPanel";
import { ActivitySegments } from "../segments/ActivitySegments";
import {
  ReturnToLibrary,
  ScreenHeader,
  useScreenLayout,
} from "../ui/ScreenHeader";
import { useMemo, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, type TextStyle, View } from "react-native";
import { Screen } from "../ui/Screen";
import { hasRoute, identity, indoorLabel } from "../engine/recording";
import { clock } from "../engine/clock";
import { runLabels } from "../library/runLabel";
import { useLibrary } from "../library/session";
import { summarise, Split } from "../summary/summary";
import { ManageRun } from "../library/ManageRun";
import { RunLogRow } from "../library/RunLogRow";
import { RunShoes } from "../gear/RunShoes";
import { ReplayMap } from "../maps/ReplayMap";
import { WatchDetails } from "../summary/WatchDetails";
import { HeartChart } from "../summary/HeartChart";
import { Action, Card, Loading, Metric, Row, T, useTheme } from "../ui/theme";

const previewCount = 6;

function Splits({ splits }: { splits: Split[] }) {
  const u = useUnits();
  const c = useTheme();
  const [expanded, setExpanded] = useState(false);
  const hasHr = splits.some((s) => s.avgHr != null);
  const fastest = Math.min(...splits.map((s) => s.pace));
  const slowest = Math.max(...splits.map((s) => s.pace));
  const numeric = {
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  } satisfies TextStyle;
  const time = { ...numeric, width: 48 } as const;
  const bpm = { ...numeric, width: 36 } as const;
  const km = { width: 46 };
  return (
    <Card style={{ gap: 14 }}>
      <Row style={{ gap: 8 }}>
        <T size={12} color={c.sub} style={km}>
          {u.unit}
        </T>
        <T size={12} color={c.sub} style={time}>
          Time
        </T>
        <T size={12} color={c.sub} style={{ ...numeric, flex: 1 }}>
          Pace {u.per}
        </T>
        {hasHr && (
          <T size={12} color={c.sub} style={bpm}>
            bpm
          </T>
        )}
      </Row>
      {(expanded ? splits : splits.slice(0, previewCount)).map((s, i) => (
        <Row
          key={i}
          style={{
            gap: 8,
            borderTopWidth: 1,
            borderColor: c.line,
            paddingTop: 14,
          }}
        >
          <T fit weight="semi" style={km}>
            {s.distance === u.scale ? i + 1 : u.number(s.distance, 3)}
          </T>
          <T fit style={time}>
            {clock(s.time)}
          </T>
          <View
            style={{
              flex: 1,
              marginLeft: 4,
              backgroundColor: c.line,
              borderRadius: 5,
            }}
          >
            <View
              style={{
                backgroundColor: c.you,
                height: 10,
                borderRadius: 5,
                width: `${100 - (65 * (s.pace - fastest)) / Math.max(1, slowest - fastest)}%`,
              }}
            />
          </View>
          <T fit weight="semi" style={time}>
            {clock(u.pace(s.pace))}
          </T>
          {hasHr && (
            <T fit style={bpm} color={c.ghost}>
              {s.avgHr == null ? "?" : Math.round(s.avgHr)}
            </T>
          )}
        </Row>
      ))}
      {splits.length > previewCount && (
        <Action
          kind="plain"
          label={
            expanded ? "Show fewer splits" : `Show all ${splits.length} splits`
          }
          press={() => setExpanded(!expanded)}
        />
      )}
    </Card>
  );
}

export default function ActivitySummary() {
  const layout = useScreenLayout();
  const u = useUnits();
  const c = useTheme();
  const [managing, manage] = useState(false);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { runs, busy } = useLibrary();
  const run = runs.find((r) => identity(r) === id);
  const data = useMemo(() => run && summarise(run, u.scale), [run, u.scale]);
  if (!run || !data) return busy ? <Loading /> : <ReturnToLibrary />;

  const { title, subtitle } = runLabels(run);
  const route = hasRoute(run);
  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ ...layout, paddingBottom: 12 }}>
          <ScreenHeader
            title={title}
            subtitle={
              (run.indoor ? indoorLabel(run) + " \u00b7 " : "") +
              (subtitle ? subtitle + ", " : "") +
              new Date(run.start * 1000).toLocaleTimeString("en-AU", {
                hour: "numeric",
                minute: "2-digit",
              })
            }
            action={
              <Action
                label="Manage run"
                text="Manage"
                press={() => manage(true)}
              />
            }
          />
        </View>
        {route && <ReplayMap run={run} />}
        <View style={{ ...layout, paddingTop: 20, gap: 24 }}>
          <Row style={{ gap: 8 }}>
            <Metric
              label={route ? "GPS distance" : "Watch distance"}
              value={u.distance(run.distance)}
            />
            <Metric
              label={
                run.indoor && !run.session?.elapsed
                  ? "Timer"
                  : run.watchTime
                    ? "Elapsed"
                    : "GPS time"
              }
              value={clock(run.duration)}
            />
            <Metric label={"Pace " + u.per} value={clock(u.pace(data.pace))} />
          </Row>

          <View style={{ gap: 8 }}>
            <RunLogRow run={run} key={id} />
            <RunShoes run={run} />
          </View>
          {route && (
            <>
              <CourseResult run={run} />
              <ActivitySegments run={run} />
              <View style={{ gap: 10 }}>
                <T display size={20}>
                  Splits
                </T>
                <Splits splits={data.splits} />
              </View>
            </>
          )}
          {(route ||
            !!data.avgHr ||
            !!data.maxHr ||
            !!run.session?.minHr ||
            !!run.session?.hrZones) && (
            <View style={{ gap: 10 }}>
              <T display size={20}>
                Heart rate
              </T>
              <Card style={{ gap: 14 }}>
                {data.avgHr || data.maxHr || run.session?.minHr ? (
                  <Row style={{ alignItems: "flex-end", gap: 8 }}>
                    {data.avgHr != null && (
                      <Metric
                        label="Average bpm"
                        value={String(Math.round(data.avgHr))}
                      />
                    )}
                    {run.session?.minHr != null && (
                      <Metric
                        label="Min bpm"
                        value={String(run.session.minHr)}
                      />
                    )}
                    {data.maxHr != null && (
                      <Metric
                        label="Max bpm"
                        value={String(Math.round(data.maxHr))}
                      />
                    )}
                  </Row>
                ) : run.session?.hrZones ? null : (
                  <T color={c.sub} style={{ lineHeight: 20 }}>
                    No heart rate saved. If your watch recorded it, re-import
                    the original file.
                  </T>
                )}
                <HeartChart run={run} />
              </Card>
            </View>
          )}
          <WatchDetails run={run} />
          <RunExport run={run} />
        </View>
      </ScrollView>
      {managing && <ManageRun run={run} close={() => manage(false)} />}
    </Screen>
  );
}
