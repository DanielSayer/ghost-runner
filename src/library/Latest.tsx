import { useUnits } from "../ui/Appearance";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import { Play, ChevronRight } from "lucide-react-native";
import { Reveal } from "../ui/motion";
import { Action, Button, Card, Row, T, useTheme } from "../ui/theme";
import { RouteThumb } from "../maps/RouteThumb";
import type { Run } from "../engine/recording";
import { clock } from "../engine/clock";
import { duration } from "../engine/analysis";
import { stretches } from "../summary/courseResult";

import {
  useLibrary,
  useSessionNavigation,
  useSessionSegments,
  useSessionTargets,
} from "./session";
import { identity, indoorLabel } from "../engine/recording";
import { whenIdle } from "./idle";
import { date, runLabels } from "./runLabel";
import { latestComparison, familiarStretch } from "./discovery";
import { RunLogRow } from "./RunLogRow";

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
      return whenIdle(analyse, 100);
    }, [latest, previous, result]),
  );
  return result?.latest === latest && result.previous === previous
    ? result.title
    : undefined;
}

export function Latest() {
  const { groups, runs, busy } = useLibrary();
  const { start, openCourse } = useSessionNavigation();
  const segments = useSessionSegments();
  const targets = useSessionTargets();
  const u = useUnits();
  const c = useTheme(),
    newest = useMemo(
      () => runs.reduce((a, b) => (b.start > a.start ? b : a)),
      [runs],
    ),
    group = newest.indoor ? undefined : groups[0];
  const { latest, previous, best } = latestComparison(group?.runs ?? [newest]);
  const { date: day, customName } = runLabels(latest);
  const change = useChange(latest, previous);
  const summary = () =>
    router.push({ pathname: "/summary", params: { id: identity(latest) } });
  const plan = group && targets.plans[group.id];
  const segment = group && familiarStretch(latest, segments.results ?? []);
  const items: { title: string; detail: string; press: () => void }[] = [];
  if (change && previous)
    items.push({
      title: change,
      detail: "Compared with " + date(previous),
      press: () => start(latest, previous),
    });
  if (group && plan && !latest.warning) {
    const gap = Math.round(latest.duration) - plan.goal;
    items.push({
      title: gap
        ? duration(gap) + (gap > 0 ? " over target" : " under target")
        : "Matched your target",
      detail: clock(plan.goal) + " target · " + group.name,
      press: () => openCourse(group.id, true),
    });
  }
  if (segment)
    items.push({
      title: segment.record
        ? "New segment best in " + clock(segment.seconds)
        : "Shared stretch across " + segment.runs + " runs",
      detail:
        segment.route.name +
        (segment.record
          ? ""
          : " \u00b7 " + clock(segment.seconds) + " this run"),
      press: () => segments.open(segment.route, latest),
    });
  if (
    best &&
    (best !== previous || !items.length || latest.duration < best.duration)
  ) {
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
        <T color={c.sub}>{day}</T>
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
              {group
                ? group.named
                  ? group.name
                  : (customName ?? group.name)
                : [indoorLabel(latest), customName]
                    .filter(Boolean)
                    .join(" \u00b7 ")}
            </T>
            <T color={c.sub}>
              {u.distance(latest.distance)} · {u.paceClock(latest)} {u.per}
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
              {latest.indoor && !latest.session?.elapsed
                ? "Timer"
                : latest.watchTime
                  ? "Elapsed time"
                  : "GPS time"}
            </T>
          )}
        </Row>
        {previous ? (
          <Action
            kind="ghost"
            icon={Play}
            disabled={busy}
            label="Replay vs previous"
            press={() => start(latest, previous)}
          />
        ) : (
          <>
            <T color={c.sub}>
              {!group
                ? "Ghosts need two GPS runs on the same route."
                : group.runs.length > 1
                  ? "No comparable earlier run on this course."
                  : "Import another run of this route to race a ghost."}
            </T>
            <Action label="View run summary" press={summary} />
          </>
        )}
        <RunLogRow key={identity(latest)} run={latest} compact />
      </Card>
      {!!items.length && (
        <T display size={20}>
          From this run
        </T>
      )}
      {items.slice(0, 3).map((item) => (
        <Reveal key={item.title}>
          <Button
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
        </Reveal>
      ))}
    </View>
  );
}
