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
import { SettingsButton } from "../../ui/ScreenHeader";
import { Reveal } from "../../ui/motion";
import { Action, IconButton, Row, T, useTheme, Loading } from "../../ui/theme";
import type { Run } from "../../engine/recording";
import { Activities } from "../../library/Activities";
import { useLibrary, useSessionNavigation } from "../../library/session";
import {
  distances as metric,
  filterRows,
  historyRows,
  sport,
} from "../../library/discovery";
import { Calendar } from "../../library/Calendar";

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
    [day, setDay] = useState<number>();
  const [calendar, toggle] = useState(false),
    [filters, show] = useState(false);
  const rows = useMemo(() => historyRows(groups), [groups]);
  const types = useMemo(
    () => Array.from(new Set(runs.map(sport))).sort(),
    [runs],
  );
  const matches = useMemo(
    () => filterRows(rows, { query, distance, type }),
    [rows, query, distance, type],
  );
  const visible = useMemo(
    () =>
      matches
        .filter((r) => day === undefined || day === r.day)
        .map((r) => r.run),
    [day, matches],
  );
  if (busy && !runs.length) return <Loading />;
  const filtered = !!(query || distance || type || day !== undefined);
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
              <SettingsButton />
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
                      placeholder="Search runs or courses"
                      accessibilityLabel="Search runs or courses"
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
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {distances.map((label, i) => (
                          <Action
                            key={label}
                            selected={distance === i}
                            kind={distance === i ? "primary" : "secondary"}
                            label={label}
                            press={() => setDistance(i)}
                          />
                        ))}
                      </ScrollView>
                      {(types.length > 1 || type) && (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ gap: 6 }}
                        >
                          {[undefined, ...types].map((t) => (
                            <Action
                              key={t ?? "all"}
                              selected={t === type}
                              kind={t === type ? "primary" : "secondary"}
                              label={t ?? "All activities"}
                              press={() => setType(t)}
                            />
                          ))}
                        </ScrollView>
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
