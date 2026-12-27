import { useCallback, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dateRangeInsets } from "../../stats/dateRangeInsets";
import { router, useFocusEffect } from "expo-router";
import { ChevronDown, Check } from "lucide-react-native";
import { Screen, tabEdges } from "../../ui/Screen";
import { useScreenLayout } from "../../ui/ScreenHeader";
import {
  Action,
  Button,
  Card,
  Loading,
  Row,
  T,
  useTheme,
} from "../../ui/theme";
import { useLibrary } from "../../library/session";
import {
  annual,
  lifetime,
  history,
  records,
  local,
  dateOf,
} from "../../stats/calendar";
import { Sheet } from "../../ui/Sheet";
import { Scoreboard } from "../../stats/Scoreboard";
import { Performance, DistanceBests } from "../../stats/Performance";

import { Volume, Summary } from "../../stats/Volume";
export default function Stats() {
  const { runs, busy, failed, retry } = useLibrary(),
    layout = useScreenLayout(),
    c = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [today, setToday] = useState(() => local(new Date()));
  useFocusEffect(
    useCallback(() => {
      setToday(local(new Date()));
    }, []),
  );
  const rows = useMemo(() => history(runs), [runs]);
  const bests = useMemo(() => records(rows), [rows]);
  const [chosen, choose] = useState<number | "All time">();
  const years = useMemo(
    () => [
      ...new Set(
        rows
          .filter((r) => r.d <= today)
          .map((r) => dateOf(r.d).getUTCFullYear()),
      ),
    ],
    [rows, today],
  );
  const year =
    chosen === "All time" || (chosen && years.includes(chosen))
      ? chosen
      : (years.at(-1) ?? dateOf(today).getUTCFullYear());
  const data = useMemo(
    () =>
      year === "All time" ? lifetime(rows, today) : annual(rows, year, today),
    [rows, year, today],
  );
  if (busy && !runs.length) return <Loading />;
  return (
    <Screen edges={tabEdges}>
      <View style={{ ...layout, paddingBottom: 8, gap: 10 }}>
        <Row>
          <T display size={26} style={{ flex: 1 }}>
            Stats
          </T>
          {!!years.length && (
            <Button
              label={year === "All time" ? year : "Year " + year}
              press={() => setOpen(true)}
              style={{ flexDirection: "row", gap: 6 }}
            >
              <T display size={18}>
                {year}
              </T>
              <ChevronDown color={c.sub} size={18} />
            </Button>
          )}
        </Row>
      </View>
      {open && (
        <Sheet
          close={() => setOpen(false)}
          header={() => (
            <T display size={20}>
              Date range
            </T>
          )}
        >
          {(dismiss) => (
            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={dateRangeInsets(insets)}
            >
              {(["All time", ...[...years].reverse()] as const).map((y) => (
                <Button
                  key={y}
                  label={String(y)}
                  selected={y === year}
                  press={() => dismiss(() => choose(y))}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                  }}
                >
                  <T size={17}>{y}</T>
                  {y === year && <Check size={18} color={c.you} />}
                </Button>
              ))}
            </ScrollView>
          )}
        </Sheet>
      )}
      <ScrollView
        key={year}
        contentContainerStyle={{ ...layout, gap: 12, paddingTop: 4 }}
      >
        {failed || !years.length ? (
          <Card style={{ gap: 14 }}>
            <T>
              {failed
                ? "Couldn’t load saved runs."
                : "Import runs to see distance, consistency and progress."}
            </T>
            <Action
              label={failed ? "Retry" : "Import runs"}
              press={failed ? retry : () => router.push("/import")}
            />
          </Card>
        ) : (
          <>
            {data.allTime && <Summary data={data} />}
            {(!data.allTime || data.monthly.length > 1) && (
              <Scoreboard data={data} />
            )}
            <DistanceBests data={data} rows={rows} />
            <Volume data={data} bests={bests} />
            <Performance data={data} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
