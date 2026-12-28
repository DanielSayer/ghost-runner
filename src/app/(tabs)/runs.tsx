import { useUnits } from "../../ui/Appearance";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { TextInput, View, ScrollView } from "react-native";
import { Screen, tabEdges } from "../../ui/Screen";
import {
  CalendarDays,
  Map,
  Plus,
  SlidersHorizontal,
} from "lucide-react-native";
import { Reveal } from "../../ui/motion";
import { Action, IconButton, Row, T, useTheme, Loading } from "../../ui/theme";
import type { Run } from "../../engine/recording";
import { runTypes, type RunType } from "../../engine/runLog";
import { Activities } from "../../library/Activities";
import { useLibrary, useSessionNavigation } from "../../library/session";
import {
  distances as metric,
  filterRows,
  rowsForDay,
  historyRows,
  sport,
} from "../../library/discovery";
import { Calendar } from "../../library/Calendar";

function FilterStrip<T>({
  options,
  value,
  select,
}: {
  options: { label: string; value: T }[];
  value: T;
  select: (value: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 6 }}
    >
      {options.map((option) => (
        <Action
          key={option.label}
          selected={value === option.value}
          kind={value === option.value ? "primary" : "secondary"}
          label={option.label}
          press={() => select(option.value)}
        />
      ))}
    </ScrollView>
  );
}

export default function Runs() {
  const c = useTheme();
  const distances =
    useUnits().unit === "km"
      ? metric
      : ["Any distance", "< 3.11 mi", "3.11–6.21 mi", "6.21+ mi"];
  const { runs, groups, busy, failed, retry } = useLibrary();
  const { start } = useSessionNavigation();
  const [swiped, swipe] = useState<Run>();
  const [query, search] = useState(""),
    [distance, setDistance] = useState(0),
    [type, setType] = useState<string>(),
    [runType, setRunType] = useState<RunType>(),
    [day, setDay] = useState<number>();
  const [calendar, toggle] = useState(false),
    [filters, show] = useState(false);
  const rows = useMemo(() => historyRows(groups, runs), [groups, runs]);
  const types = useMemo(
    () => Array.from(new Set(runs.map(sport))).sort(),
    [runs],
  );
  const loggedTypes = useMemo(() => {
    const used = new Set(runs.map((r) => r.log?.type));
    return runTypes.filter((t) => used.has(t) || t === runType);
  }, [runs, runType]);
  const matches = useMemo(
    () => filterRows(rows, { query, distance, type, runType }),
    [rows, query, distance, type, runType],
  );
  const visible = useMemo(
    () => rowsForDay(matches, day).map((r) => r.run),
    [day, matches],
  );
  if (busy && !runs.length) return <Loading />;
  const filtered = !!(query || distance || type || runType || day !== undefined);
  return (
    <Screen edges={tabEdges}>
      <Activities
        runs={runs}
        history={visible}
        start={start}
        busy={busy}
        swiped={swiped}
        swipe={swipe}
        header={
          <View style={{ gap: 10 }}>
            <Row style={{ gap: 8 }}>
              <T display size={26} style={{ flex: 1 }}>
                Runs
              </T>
              <Action
                icon={Map}
                label="Explore running map"
                text="Map"
                press={() => router.push("/explore")}
              />
              <Action
                icon={Plus}
                text="Import"
                label="Import runs"
                loading={busy}
                press={() => router.push("/import")}
              />
            </Row>
            {failed ? (
              <>
                <T>Could not load runs. Your saved library is unchanged.</T>
                <Action label="Retry" press={retry} />
              </>
            ) : (
              !!runs.length && (
                <>
                  <Row style={{ gap: 8 }}>
                    <TextInput
                      style={{
                        flex: 1,
                        minHeight: 46,
                        borderRadius: 16,
                        backgroundColor: c.panel,
                        paddingHorizontal: 14,
                        color: c.ink,
                        fontFamily: c.body,
                      }}
                      placeholderTextColor={c.sub}
                      placeholder="Runs, courses or notes"
                      accessibilityLabel="Search runs, courses or notes"
                      value={query}
                      onChangeText={search}
                    />
                    <IconButton
                      label="Filters"
                      icon={SlidersHorizontal}
                      press={() => show(!filters)}
                    />
                    <IconButton
                      label="Calendar"
                      icon={CalendarDays}
                      press={() => {
                        toggle(!calendar);
                        setDay(undefined);
                      }}
                    />
                  </Row>
                  {filters && (
                    <Reveal style={{ gap: 10 }}>
                      {!!loggedTypes.length && (
                        <FilterStrip
                          options={[undefined, ...loggedTypes].map((value) => ({
                            label: value ?? "All run types",
                            value,
                          }))}
                          value={runType}
                          select={setRunType}
                        />
                      )}
                      <FilterStrip
                        options={distances.map((label, value) => ({
                          label,
                          value,
                        }))}
                        value={distance}
                        select={setDistance}
                      />
                      {(types.length > 1 || type) && (
                        <FilterStrip
                          options={[undefined, ...types].map((value) => ({
                            label: value ?? "All activities",
                            value,
                          }))}
                          value={type}
                          select={setType}
                        />
                      )}
                    </Reveal>
                  )}
                  {calendar && (
                    <Reveal>
                      <Calendar rows={matches} day={day} select={setDay} />
                    </Reveal>
                  )}
                  {filtered && (
                    <Row>
                      <T color={c.sub} style={{ flex: 1 }}>
                        {[
                          visible.length + " of " + runs.length,
                          distance ? distances[distance] : "",
                          type,
                          runType,
                          day !== undefined
                            ? new Date(day).toLocaleDateString("en-AU")
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </T>
                      <Action
                        kind="plain"
                        label="Clear filters"
                        press={() => {
                          search("");
                          setType(undefined);
                          setRunType(undefined);
                          setDistance(0);
                          setDay(undefined);
                        }}
                      />
                    </Row>
                  )}
                </>
              )
            )}
          </View>
        }
      />
    </Screen>
  );
}
