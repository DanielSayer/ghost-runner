import { useMemo, useState, type ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { duration } from "../engine/analysis";
import type { Crossing } from "../engine/effort";
import { clock } from "../engine/clock";
import { count, date } from "../library/runLabel";
import { Action, Card, Row, T, useTheme } from "../ui/theme";
import {
  heartRateBands,
  sessionBests,
  segmentInsights,
  type Insights,
  type Session,
} from "./insights";

const bpm = (low: number) => low + "–" + (low + 9) + " bpm";
const change = (delta: number, less: string, more: string) =>
  delta ? duration(delta) + " " + (delta < 0 ? less : more) : "Same";

function Note({ children }: { children: ReactNode }) {
  const c = useTheme();
  return (
    <T size={13} color={c.sub}>
      {children}
    </T>
  );
}

function Stat({
  label,
  value,
  caption,
}: {
  label: string;
  value: string;
  caption: string;
}) {
  const c = useTheme();
  return (
    <View accessible style={{ flexGrow: 1, flexBasis: 120, gap: 2 }}>
      <T size={13} color={c.sub}>
        {label}
      </T>
      <T display fit size={28}>
        {value}
      </T>
      <T size={12} color={c.sub}>
        {caption}
      </T>
    </View>
  );
}

function Line({
  title,
  caption,
  value,
  detail,
}: {
  title: string;
  caption?: string;
  value: string;
  detail?: string;
}) {
  const c = useTheme();
  return (
    <View
      accessible
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 12,
        rowGap: 2,
        borderTopWidth: 1,
        borderColor: c.line,
        paddingTop: 10,
      }}
    >
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 100, gap: 2 }}>
        <T weight="semi">{title}</T>
        {caption && (
          <T size={12} color={c.sub}>
            {caption}
          </T>
        )}
      </View>
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        <T display size={17}>
          {value}
        </T>
        {detail && (
          <T size={12} color={c.sub}>
            {detail}
          </T>
        )}
      </View>
    </View>
  );
}

/** Newest first, with older rows on demand. */
function Recent({
  rows,
  noun,
  render,
}: {
  rows: Session[];
  noun: string;
  render: (s: Session, i: number) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const newest = rows.map((s, i) => render(s, i)).reverse();
  return (
    <>
      {all ? newest : newest.slice(0, 5)}
      {rows.length > 5 && (
        <Action
          kind="plain"
          label={all ? `Show fewer ${noun}` : `All ${rows.length} ${noun}`}
          press={() => setAll(!all)}
        />
      )}
    </>
  );
}

function Sessions({ sessions }: { sessions: Session[] }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const low = Math.min(...sessions.map((s) => s.best));
  const high = Math.max(...sessions.map((s) => s.slowest));
  const at = (t: number) => ((t - low) * 100) / Math.max(1, high - low);
  const plot = width / fontScale >= 300 && high > low;
  const dot = (
    <View
      style={{
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: c.you,
      }}
    />
  );
  const tick = (
    <View
      style={{
        width: 3,
        height: 16,
        borderRadius: 2,
        backgroundColor: c.ink,
      }}
    />
  );
  return (
    <Card style={{ gap: 10 }}>
      <Row style={{ flexWrap: "wrap", gap: 8 }}>
        <T display size={19}>
          Sessions
        </T>
        {plot && (
          <Row style={{ gap: 6 }}>
            {dot}
            <T size={12} color={c.sub} style={{ marginRight: 6 }}>
              Best
            </T>
            {tick}
            <T size={12} color={c.sub}>
              Median
            </T>
          </Row>
        )}
      </Row>
      <Recent
        rows={sessions}
        noun="sessions"
        render={(s, i) => (
          <View
            key={i}
            accessible
            accessibilityLabel={`${date(s.run)}, ${count(s.count, "effort")}, best ${clock(s.best)}, median ${clock(s.median)}, slowest ${clock(s.slowest)}`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              minHeight: 40,
            }}
          >
            <View style={{ width: "34%", gap: 2 }}>
              <T size={13} weight="semi">
                {date(s.run)}
              </T>
              <T size={12} color={c.sub}>
                {count(s.count, "effort")}
              </T>
            </View>
            {plot && (
              // Inset by half a dot so marks at either end stay inside.
              <View
                style={{ flex: 1, height: 16, paddingHorizontal: 5 }}
                importantForAccessibility="no-hide-descendants"
              >
                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      position: "absolute",
                      top: 6,
                      height: 4,
                      borderRadius: 2,
                      left: `${at(s.best)}%`,
                      right: `${100 - at(s.slowest)}%`,
                      backgroundColor: c.sub,
                      opacity: 0.5,
                    }}
                  />
                  <View
                    style={{
                      position: "absolute",
                      top: 3,
                      left: `${at(s.best)}%`,
                      marginLeft: -5,
                    }}
                  >
                    {dot}
                  </View>
                  {s.count > 1 && (
                    <View
                      style={{
                        position: "absolute",
                        left: `${at(s.median)}%`,
                        marginLeft: -1.5,
                      }}
                    >
                      {tick}
                    </View>
                  )}
                </View>
              </View>
            )}
            <View style={{ minWidth: 48, alignItems: "flex-end", gap: 2 }}>
              <T display size={17}>
                {clock(s.best)}
              </T>
              {s.count > 1 && (
                <T
                  size={12}
                  color={c.sub}
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {(plot ? "" : "Median ") + clock(s.median)}
                </T>
              )}
            </View>
          </View>
        )}
      />
    </Card>
  );
}

function Comparison({ now, before }: { now: Session; before: Session }) {
  const rows = [
    { title: "Best", a: before.best, b: now.best, format: clock },
    { title: "Median", a: before.median, b: now.median, format: clock },
  ];
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ gap: 4 }}>
        <T display size={19}>
          Latest vs previous
        </T>
        <Note>
          {date(now.run)} ({count(now.count, "effort")}) vs {date(before.run)} (
          {count(before.count, "effort")})
        </Note>
      </View>
      {(now.count > 1 || before.count > 1 ? rows : rows.slice(0, 1)).map(
        ({ title, a, b, format }) => (
          <Line
            key={title}
            title={title}
            value={format(a) + " → " + format(b)}
            detail={change(b - a, "faster", "slower")}
          />
        ),
      )}
      {now.spread != null && before.spread != null && (
        <Line
          title="Spread"
          value={duration(before.spread) + " → " + duration(now.spread)}
          detail={change(now.spread - before.spread, "tighter", "wider")}
        />
      )}
    </Card>
  );
}

function Records({ records }: { records: Session[] }) {
  return (
    <Card style={{ gap: 10 }}>
      <T display size={19}>
        Best time progression
      </T>
      <Recent
        rows={records}
        noun="best times"
        render={(s, i) => (
          <Line
            key={i}
            title={date(s.run)}
            value={clock(s.best)}
            detail={
              i
                ? duration(records[i - 1].best - s.best) + " faster"
                : "First session"
            }
          />
        )}
      />
      {records.length === 1 && <Note>No later session was faster.</Note>}
    </Card>
  );
}

function Overview({ data, filtered }: { data: Insights; filtered: boolean }) {
  const { best, recent, sessions, spread, typical } = data;
  const single = sessions.length === 1;
  return (
    <Card style={{ gap: 12 }}>
      <Row style={{ flexWrap: "wrap", alignItems: "flex-end", gap: 12 }}>
        <Stat
          label={
            data.count === 1
              ? "Only effort"
              : filtered
                ? "Best in this range"
                : "All-time best"
          }
          value={clock(best.best)}
          caption={date(best.run)}
        />
        {recent ? (
          <Stat
            label={
              recent.count === 1
                ? "Latest session"
                : `Last ${recent.count} sessions`
            }
            value={clock(recent.best.best)}
            caption={date(recent.best.run)}
          />
        ) : (
          data.count > 1 && (
            <Stat
              label="Median"
              value={clock(best.median)}
              caption={count(data.count, "effort")}
            />
          )
        )}
      </Row>
      {!single && (
        <Line
          title="Typical session"
          caption={`Median across ${sessions.length} sessions`}
          value={clock(typical)}
        />
      )}
      {spread && (
        <Line
          title={single ? "Spread" : "Typical spread"}
          caption={
            single
              ? "Median gap from the session median"
              : `Median gap from the session median, ${count(spread.sessions, "session")} with 3+ efforts`
          }
          value={duration(spread.seconds)}
        />
      )}
      {single && (
        <Note>Match another run to see progression and compare sessions.</Note>
      )}
    </Card>
  );
}

function HeartRateFilter({
  heart,
  selected,
  select,
}: {
  heart: ReturnType<typeof heartRateBands>;
  selected?: number;
  select: (low?: number) => void;
}) {
  const c = useTheme();
  const { bands, measured, total, short } = heart;
  return (
    <View style={{ gap: 8 }}>
      <T weight="semi">Average heart rate</T>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Average heart rate"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {[undefined, ...bands.map((b) => b.low)].map((low) => {
          const checked = low === selected;
          return (
            <Pressable
              key={low ?? "all"}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              onPress={() => select(low)}
              style={({ pressed }) => ({
                minHeight: 44,
                minWidth: 44,
                paddingHorizontal: 14,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 22,
                borderWidth: 1.5,
                borderColor: checked ? c.you : c.line,
                backgroundColor: checked ? c.line : undefined,
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <T weight="semi" size={13} color={checked ? c.ink : c.sub}>
                {low == null ? "All" : bpm(low)}
              </T>
            </Pressable>
          );
        })}
      </View>
      {(measured < total || short) && (
        <Note>
          {[
            measured < total &&
              `Reliable for ${measured} of ${count(total, "effort")}.`,
            short &&
              "Heart rate lags, so compare efforts under 2 minutes with care.",
          ]
            .filter(Boolean)
            .join(" ")}
        </Note>
      )}
    </View>
  );
}

/** Facts from matched efforts. Each session counts once, however many reps. */
export function SegmentInsights({
  efforts,
  laps = 1,
}: {
  efforts: Crossing[];
  laps?: number;
}) {
  const c = useTheme();
  const rolling =
    laps > 1 ||
    efforts.some(
      (e, i) =>
        i > 0 &&
        e.source === efforts[i - 1].source &&
        e.start < efforts[i - 1].end - 1,
    );
  const [low, select] = useState<number>();
  const eligible = useMemo(
    () => (rolling ? sessionBests(efforts) : efforts),
    [efforts, rolling],
  );
  const heart = useMemo(() => heartRateBands(eligible), [eligible]);
  // A band that already holds every effort would filter nothing.
  const useful =
    !rolling && heart.bands.some((b) => b.efforts.length < heart.total);
  const band = useful ? heart.bands.find((b) => b.low === low) : undefined;
  const data = useMemo(
    () => segmentInsights(band?.efforts ?? eligible),
    [band, eligible],
  );
  const excluded = efforts.filter((e) => e.uncertain).length;
  const gaps = excluded > 0 && (
    <Note>
      {count(excluded, "effort")} left out. Uncertain GPS readings make{" "}
      {excluded === 1 ? "its time an estimate" : "their times estimates"}.
    </Note>
  );
  if (!data)
    return (
      <Card style={{ gap: 6 }}>
        <T weight="semi" size={16}>
          {excluded ? "No reliable times yet" : "No matched efforts yet"}
        </T>
        {gaps || (
          <T color={c.sub}>Runs that cover this segment will appear here.</T>
        )}
      </Card>
    );
  return (
    <View style={{ gap: 14 }}>
      {rolling && (
        <Note>
          Efforts can overlap. Each run contributes its fastest{" "}
          {laps > 1 ? laps + " consecutive laps" : "effort"}.
        </Note>
      )}
      {useful && (
        <HeartRateFilter heart={heart} selected={band?.low} select={select} />
      )}
      <Overview data={data} filtered={!!band} />
      {data.previous && (
        <>
          <Comparison now={data.latest} before={data.previous} />
          <Sessions sessions={data.sessions} />
          <Records records={data.records} />
        </>
      )}
      {gaps}
    </View>
  );
}
