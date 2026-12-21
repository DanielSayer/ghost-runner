import { useMemo, useState } from "react";
import { isRunningInExpoGo } from "expo";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  HeartPulse,
  ChartNoAxesColumn,
} from "lucide-react-native";
import { identity } from "../catalog";
import { clock } from "../race";
import { date, runLabel } from "../runLabel";
import { useSession } from "../session";
import { summarise, Split } from "../summary";
import { HeartChart } from "../HeartChart";
import { Button, Loading, Row, T, useTheme } from "../theme";

function Metric({ label, value }: { label: string; value: string }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View style={{ flex: 1 }}>
      <T color={c.sub} size={12}>
        {label}
      </T>
      <T display size={width < 360 ? 26 : 32}>
        {value}
      </T>
    </View>
  );
}

function Splits({ splits }: { splits: Split[] }) {
  const c = useTheme();
  const hasHr = splits.some((s) => s.avgHr != null);
  const fastest = Math.min(...splits.map((s) => s.pace));
  const slowest = Math.max(...splits.map((s) => s.pace));
  const right = { flex: 1, textAlign: "right" } as const;
  return (
    <View style={{ gap: 12 }}>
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
          <T style={{ width: 58 }}>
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
    </View>
  );
}

export default function ActivitySummary() {
  const c = useTheme();
  const [heart, setHeart] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { runs, busy } = useSession();
  const run = runs.find((r) => identity(r) === id);
  const data = useMemo(() => run && summarise(run), [run]);
  if (!run || !data) return busy ? <Loading /> : <Redirect href="/" />;
  const watch = run.session;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          width: "100%",
          maxWidth: 540,
          alignSelf: "center",
          padding: 16,
          paddingBottom: 36,
          gap: 22,
        }}
      >
        <Row
          style={{
            justifyContent: "flex-start",
            gap: 8,
            marginLeft: -12,
            marginRight: isRunningInExpoGo() ? 52 : 0,
          }}
        >
          <Button label="Back" press={() => router.back()}>
            <ChevronLeft color={c.you} />
          </Button>
          <View style={{ gap: 2, flex: 1 }}>
            <T display size={32}>
              {runLabel(run)}
            </T>
            <T color={c.sub}>
              {runLabel(run) !== date(run) && date(run) + " · "}
              {new Date(run.start * 1000).toLocaleTimeString("en-AU", {
                hour: "numeric",
                minute: "2-digit",
              })}
            </T>
          </View>
        </Row>
        <Row
          style={{
            backgroundColor: c.panel,
            borderRadius: c.radius,
            padding: 16,
            gap: 8,
          }}
        >
          <Metric label="GPS km" value={(run.distance / 1000).toFixed(2)} />
          <Metric
            label={run.watchTime ? "Elapsed" : "GPS time"}
            value={clock(run.duration)}
          />
          <Metric label="Pace /km" value={clock(data.pace)} />
        </Row>

        {run.warning && <T color={c.warning}>{run.warning}</T>}
        {run.gpsStart == null && (
          <T size={13} color={c.sub}>
            Re-import the original for watch totals.
          </T>
        )}
        <View accessibilityRole="tablist">
          <Row>
            {[false, true].map((isHeart) => {
              const selected = isHeart === heart;
              const tint = selected ? c.you : c.sub;
              const Icon = isHeart ? HeartPulse : ChartNoAxesColumn;
              return (
                <Pressable
                  key={String(isHeart)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => setHeart(isHeart)}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    justifyContent: "center",
                    borderBottomWidth: 2,
                    borderColor: selected ? c.you : c.line,
                  }}
                >
                  <Row style={{ justifyContent: "center", gap: 7 }}>
                    <Icon size={18} color={tint} />
                    <T color={tint}>{isHeart ? "Heart rate" : "Splits"}</T>
                  </Row>
                </Pressable>
              );
            })}
          </Row>
        </View>
        {heart ? (
          <View style={{ gap: 14 }}>
            {data.avgHr || data.maxHr ? (
              <Row>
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
          </View>
        ) : (
          <Splits splits={data.splits} />
        )}
        {!!(watch?.distance || watch?.timer) && (
          <View style={{ borderTopWidth: 1, borderColor: c.line }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setExpanded(!expanded)}
              style={{ paddingVertical: 15 }}
            >
              <Row>
                <T color={c.sub}>Watch details</T>
                {expanded ? (
                  <ChevronUp color={c.sub} size={18} />
                ) : (
                  <ChevronDown color={c.sub} size={18} />
                )}
              </Row>
            </Pressable>
            {expanded && (
              <Row>
                {!!watch.distance && (
                  <Metric
                    label="Watch km"
                    value={(watch.distance / 1000).toFixed(3)}
                  />
                )}
                {!!watch.timer && (
                  <Metric label="Timer" value={clock(watch.timer)} />
                )}
              </Row>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
