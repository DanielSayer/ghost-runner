import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { useMemo, useState } from "react";
import { Redirect, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { identity } from "../library/catalog";
import { clock } from "../engine/race";
import { date, runLabel } from "../library/runLabel";
import { useSession } from "../library/session";
import { summarise, Split } from "../summary/summary";
import { ManageRun } from "../library/ManageRun";
import { ReplayMap } from "../maps/ReplayMap";
import { HeartChart } from "../summary/HeartChart";
import {
  Action,
  Card,
  Loading,
  Metric,
  Row,
  Segmented,
  T,
  useTheme,
} from "../ui/theme";

function Splits({ splits }: { splits: Split[] }) {
  const c = useTheme();
  const hasHr = splits.some((s) => s.avgHr != null);
  const fastest = Math.min(...splits.map((s) => s.pace));
  const slowest = Math.max(...splits.map((s) => s.pace));
  const right = { flex: 1, textAlign: "right" } as const;
  return (
    <Card style={{ gap: 12 }}>
      <Row>
        <T size={12} color={c.sub} style={{ width: 58 }}>
          Km
        </T>
        <T size={12} color={c.sub} style={{ flex: 1 }}>
          Time
        </T>
        <T size={12} color={c.sub} style={{ ...right, flex: 2 }}>
          Pace /km
        </T>
        {hasHr && (
          <T size={12} color={c.sub} style={right}>
            Bpm
          </T>
        )}
      </Row>
      {splits.map((s, i) => (
        <Row
          key={i}
          style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 12 }}
        >
          <T weight="semi" style={{ width: 58 }}>
            {s.distance === 1000
              ? i + 1
              : Math.max(1, Math.round(s.distance)) + " m"}
          </T>
          <T style={{ flex: 1 }}>{clock(s.time)}</T>
          <Row style={{ flex: 2, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <View
                style={{
                  backgroundColor: c.you,
                  height: 8,
                  borderRadius: 4,
                  width: `${100 - (65 * (s.pace - fastest)) / Math.max(1, slowest - fastest)}%`,
                }}
              />
            </View>
            <T>{clock(s.pace)}</T>
          </Row>
          {hasHr && (
            <T style={right} color={c.ghost}>
              {s.avgHr == null ? "—" : Math.round(s.avgHr)}
            </T>
          )}
        </Row>
      ))}
    </Card>
  );
}

const tabs = [
  { value: "Splits", text: "Splits" },
  { value: "Heart rate", text: "Heart rate" },
  { value: "Map", text: "Map" },
] as const;

export default function ActivitySummary() {
  const layout = useScreenLayout();
  const c = useTheme();
  const [managing, manage] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]["value"]>("Splits");
  const { id } = useLocalSearchParams<{ id: string }>();
  const { runs, busy } = useSession();
  const run = runs.find((r) => identity(r) === id);
  const data = useMemo(() => run && summarise(run), [run]);
  if (!run || !data) return busy ? <Loading /> : <Redirect href="/" />;

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ ...layout, gap: 14 }}>
        <ScreenHeader
          title={runLabel(run)}
          subtitle={
            (runLabel(run) !== date(run) ? date(run) + ", " : "") +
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
        <Card style={{ flexDirection: "row", gap: 8 }}>
          <Metric
            label="GPS distance"
            value={(run.distance / 1000).toFixed(2) + " km"}
          />
          <Metric
            label={run.watchTime ? "Elapsed" : "GPS time"}
            value={clock(run.duration)}
          />
          <Metric label="Pace /km" value={clock(data.pace)} />
        </Card>

        {run.warning && <T color={c.warning}>{run.warning}</T>}
        <Segmented role="tab" options={tabs} value={tab} change={setTab} />
        {tab === "Map" ? (
          <View
            style={{
              borderRadius: c.radius,
              backgroundColor: c.panel,
              overflow: "hidden",
            }}
          >
            <ReplayMap run={run} />
          </View>
        ) : tab === "Heart rate" ? (
          <Card style={{ gap: 14 }}>
            {data.avgHr || data.maxHr ? (
              <Row style={{ alignItems: "flex-end", gap: 8 }}>
                {data.avgHr != null && (
                  <Metric
                    label="Average bpm"
                    value={String(Math.round(data.avgHr))}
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
                No heart rate saved. If your watch recorded it, re-import the
                original file.
              </T>
            )}
            <HeartChart run={run} />
          </Card>
        ) : (
          <Splits splits={data.splits} />
        )}
      </ScrollView>
      {managing && <ManageRun run={run} close={() => manage(false)} />}
    </SafeAreaView>
  );
}
