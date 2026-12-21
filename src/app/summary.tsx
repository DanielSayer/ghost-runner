import { useMemo } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, HeartPulse } from "lucide-react-native";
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
      <T display size={27}>
        Kilometre splits
      </T>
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
        <Row style={{ justifyContent: "flex-start", gap: 8, marginLeft: -12 }}>
          <Button label="Back" press={() => router.back()}>
            <ChevronLeft color={c.you} />
          </Button>
          <T>Activity summary</T>
        </Row>
        <View style={{ gap: 4 }}>
          <T display size={36}>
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
        {!!(watch?.distance || watch?.timer) && (
          <T color={c.sub} size={13}>
            {[
              watch.distance &&
                (watch.distance / 1000).toFixed(3) + " km watch",
              watch.timer && clock(watch.timer) + " timer",
            ]
              .filter(Boolean)
              .join(" · ")}
          </T>
        )}
        <View style={{ gap: 10 }}>
          <Row style={{ justifyContent: "flex-start", gap: 8 }}>
            <HeartPulse size={21} color={c.ghost} />
            <T display size={27}>
              Heart rate
            </T>
          </Row>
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
        {run.warning && <T color={c.warning}>{run.warning}</T>}
        <Splits splits={data.splits} />
      </ScrollView>
    </SafeAreaView>
  );
}
