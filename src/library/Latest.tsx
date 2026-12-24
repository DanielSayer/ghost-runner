import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Play, ChevronRight } from "lucide-react-native";
import { Action, Button, Card, Row, T, useTheme } from "../ui/theme";
import { RouteThumb } from "../maps/RouteThumb";
import { Run, clock } from "../engine/race";
import { duration } from "../engine/analysis";
import { stretches } from "../summary/courseResult";
import { SegmentRow } from "../segments/SegmentRow";
import { useSession } from "./session";
import { identity } from "./catalog";
import { date, runLabel } from "./runLabel";
import { latestComparison, compatibleSport } from "./discovery";

function useChange(latest: Run, previous?: Run) {
  const [result, set] = useState<{
    latest: Run;
    previous: Run;
    title: string;
  }>();
  useFocusEffect(
    useCallback(() => {
      if (
        !previous ||
        latest.distance < 1050 ||
        (result?.latest === latest && result.previous === previous)
      )
        return;
      const analyse = () => {
        const change = stretches(latest, previous).sort(
          (a, b) => Math.abs(b.gain) - Math.abs(a.gain),
        )[0];
        if (change)
          set({
            latest,
            previous,
            title:
              (change.gain > 0 ? "Gained " : "Lost ") +
              duration(change.gain) +
              " in " +
              change.where,
          });
      };
      if (typeof requestIdleCallback === "undefined") {
        const timer = setTimeout(analyse, 100);
        return () => clearTimeout(timer);
      }
      const task = requestIdleCallback(analyse);
      return () => cancelIdleCallback(task);
    }, [latest, previous, result]),
  );
  return result?.latest === latest && result.previous === previous
    ? result.title
    : undefined;
}

export function Latest() {
  const { groups, start, openCourse, targets, segments, busy } = useSession();
  const c = useTheme(),
    group = groups[0];
  const { latest, previous, best } = latestComparison(group.runs);
  const change = useChange(latest, previous);
  const summary = () =>
    router.push({ pathname: "/summary", params: { id: identity(latest) } });
  const plan = targets.plans[group.id];
  const segment = segments.results?.find(
    (s) =>
      s.efforts.some((e) => e.source === latest) &&
      s.efforts.some(
        (e) => e.source !== latest && compatibleSport(e.source, latest),
      ),
  );
  const items: { title: string; detail: string; press: () => void }[] = [];
  if (change && previous)
    items.push({
      title: change,
      detail: "Compared with " + date(previous),
      press: () => start(latest, previous),
    });
  if (plan && !latest.warning) {
    const gap = Math.round(latest.duration) - plan.goal;
    items.push({
      title: gap
        ? duration(gap) + (gap > 0 ? " over target" : " under target")
        : "Matched your target",
      detail: clock(plan.goal) + " target · " + group.name,
      press: () => openCourse(group.id, true),
    });
  }
  if (best) {
    const gap = Math.round(latest.duration) - Math.round(best.duration);
    items.push({
      title:
        gap === 0
          ? "Matched your previous best"
          : gap < 0
            ? "New best by " + duration(gap)
            : duration(gap) + " off your best",
      detail: "Previous best · " + clock(best.duration) + " on " + date(best),
      press: () => start(latest, best),
    });
  }
  return (
    <View style={{ gap: 14 }}>
      <Row>
        <T display size={26}>
          Latest run
        </T>
        <T color={c.sub}>{date(latest)}</T>
      </Row>
      <Card style={{ gap: 16 }}>
        <Button
          label="View latest run summary"
          press={summary}
          style={{ flexDirection: "row", gap: 12 }}
        >
          <RouteThumb run={latest} />
          <View style={{ flex: 1, gap: 3 }}>
            <T weight="bold" size={17}>
              {group.named || runLabel(latest) === date(latest)
                ? group.name
                : runLabel(latest)}
            </T>
            <T color={c.sub}>
              {(latest.distance / 1000).toFixed(2)} km ·{" "}
              {clock((latest.duration * 1000) / latest.distance)} /km
            </T>
          </View>
          <ChevronRight size={20} color={c.sub} />
        </Button>
        <Row style={{ gap: 10, flexWrap: "wrap" }}>
          <T display size={38}>
            {clock(latest.duration)}
          </T>
          {previous ? (
            <T weight="semi" color={c.you}>
              {Math.round(latest.duration) === Math.round(previous.duration)
                ? "Matched last time"
                : duration(
                    Math.round(latest.duration) - Math.round(previous.duration),
                  ) +
                  (latest.duration < previous.duration
                    ? " faster than last time"
                    : " slower than last time")}
            </T>
          ) : (
            <T color={c.sub}>
              {latest.watchTime ? "Elapsed time" : "GPS time"}
            </T>
          )}
        </Row>
        {previous ? (
          <Action
            kind="primary"
            icon={Play}
            disabled={busy}
            label="Replay vs previous"
            press={() => start(latest, previous)}
          />
        ) : (
          <>
            <T color={latest.warning ? c.warning : c.sub}>
              {latest.warning ||
                (group.runs.length > 1
                  ? "No comparable earlier run on this course."
                  : "Import another run of this route to race a ghost.")}
            </T>
            <Action kind="primary" label="View run summary" press={summary} />
          </>
        )}
      </Card>
      {(!!items.length || segment) && (
        <T display size={20}>
          From this run
        </T>
      )}
      {items.map((item) => (
        <Button
          key={item.title}
          disabled={busy}
          label={item.title + ", " + item.detail}
          press={item.press}
          style={{
            backgroundColor: c.panel,
            padding: 16,
            borderRadius: c.radius,
            flexDirection: "row",
            gap: 8,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <T weight="bold" size={16}>
              {item.title}
            </T>
            <T color={c.sub}>{item.detail}</T>
          </View>
          <ChevronRight size={18} color={c.sub} />
        </Button>
      ))}
      {segment && items.length < 3 && (
        <SegmentRow result={segment} run={latest} />
      )}
    </View>
  );
}
