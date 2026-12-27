import { useCallback, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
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
import { annual, history, records, local, dateOf } from "../../stats/calendar";
import { Performance } from "../../stats/Performance";
import { Segmented } from "../../ui/theme";
import { Volume } from "../../stats/Volume";
export default function Stats() {
  const { runs, busy, failed, retry } = useLibrary(),
    layout = useScreenLayout(),
    c = useTheme();
  const [section, switchTo] = useState(0);
  const [today, setToday] = useState(() => local(new Date()));
  useFocusEffect(
    useCallback(() => {
      setToday(local(new Date()));
    }, []),
  );
  const rows = useMemo(() => history(runs), [runs]);
  const bests = useMemo(() => records(rows), [rows]);
  const [chosen, choose] = useState<number>();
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
    chosen && years.includes(chosen)
      ? chosen
      : (years.at(-1) ?? dateOf(today).getUTCFullYear());
  const data = useMemo(() => annual(rows, year, today), [rows, year, today]);
  const i = years.indexOf(year);
  const arrow = (direction: number) => {
    const next = years[i + direction],
      Icon = direction < 0 ? ChevronLeft : ChevronRight;
    return (
      <Button
        label={direction < 0 ? "Previous year" : "Next year"}
        disabled={!next}
        press={() => choose(next)}
        style={{ width: 44, height: 44 }}
      >
        <Icon color={next ? c.you : c.line} size={22} />
      </Button>
    );
  };
  if (busy && !runs.length) return <Loading />;
  return (
    <Screen edges={tabEdges}>
      <View style={{ ...layout, paddingBottom: 8, gap: 10 }}>
        <Row>
          <T display size={26} style={{ flex: 1 }}>
            Stats
          </T>
          {!!years.length && (
            <>
              {arrow(-1)}
              <T display size={18}>
                {year}
              </T>
              {arrow(1)}
            </>
          )}
        </Row>
        {!!years.length && (
          <Segmented
            role="tab"
            options={[
              { text: "Volume", value: 0 },
              { text: "Performance", value: 1 },
            ]}
            value={section}
            change={switchTo}
          />
        )}
      </View>
      <ScrollView
        key={year + "-" + section}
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
        ) : section ? (
          <Performance data={data} rows={rows} />
        ) : (
          <Volume data={data} bests={bests} />
        )}
      </ScrollView>
    </Screen>
  );
}
