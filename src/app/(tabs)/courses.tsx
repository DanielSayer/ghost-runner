import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Star, ChevronRight } from "lucide-react-native";
import { SettingsButton, useScreenLayout } from "../../ui/ScreenHeader";
import {
  Action,
  Button,
  Card,
  Loading,
  Row,
  T,
  useTheme,
} from "../../ui/theme";
import { RouteThumb } from "../../maps/RouteThumb";
import { clock } from "../../engine/clock";
import { count, date } from "../../library/runLabel";
import {
  useLibrary,
  useSessionNavigation,
  useSessionTargets,
} from "../../library/session";

export default function Courses() {
  const c = useTheme(),
    layout = useScreenLayout();
  const { groups, busy, failed, retry, editCourse } = useLibrary();
  const { openCourse } = useSessionNavigation();
  const targets = useSessionTargets();
  const [error, setError] = useState(false);
  const rows = useMemo(
    () =>
      [...groups].sort(
        (a, b) =>
          Number(b.favourite) - Number(a.favourite) ||
          Number(b.runs.length > 1) - Number(a.runs.length > 1),
      ),
    [groups],
  );
  if (busy && !groups.length) return <Loading />;
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1 }}>
      <FlatList
        data={rows}
        contentContainerStyle={{ ...layout, gap: 12 }}
        keyExtractor={(g) => g.id}
        ListHeaderComponent={
          <View style={{ gap: 6 }}>
            <Row>
              <T display size={26}>
                Courses
              </T>
              <SettingsButton />
            </Row>
            {error && (
              <T color={c.warning}>Couldn’t save favourite. Try again.</T>
            )}
          </View>
        }
        ListEmptyComponent={
          failed ? (
            <Card style={{ gap: 10 }}>
              <T>Could not load courses. Your saved library is unchanged.</T>
              <Action label="Retry" press={retry} />
            </Card>
          ) : (
            <Card style={{ gap: 14 }}>
              <T>
                Import a run to see its course. Repeat the route to compare
                attempts.
              </T>
              <Action
                label="Import runs"
                press={() => router.push("/import")}
              />
            </Card>
          )
        }
        renderItem={({ item: g, index }) => {
          const latest = g.runs[0],
            plan = targets.plans[g.id];
          const section = (group: typeof g) =>
            group.favourite
              ? "Favourites"
              : group.runs.length > 1
                ? "Repeated routes"
                : "One attempt";
          return (
            <View style={{ gap: 10 }}>
              {(!index || section(rows[index - 1]) !== section(g)) && (
                <T weight="semi" color={c.sub}>
                  {section(g)}
                </T>
              )}
              <Card style={{ gap: 8, padding: 14 }}>
                <Row style={{ gap: 6 }}>
                  <Button
                    label={
                      g.name +
                      ", " +
                      count(g.runs.length, "attempt") +
                      ", view course history"
                    }
                    press={() => openCourse(g.id)}
                    style={{ flex: 1, flexDirection: "row", gap: 12 }}
                  >
                    <RouteThumb run={latest} />
                    <View style={{ flex: 1, gap: 3 }}>
                      <T weight="bold" size={17}>
                        {g.name}
                      </T>
                      <T color={c.sub} size={13}>
                        {count(g.runs.length, "attempt")} · {date(latest)}
                      </T>
                    </View>
                  </Button>
                  <Button
                    label={
                      (g.favourite ? "Unfavourite " : "Favourite ") + g.name
                    }
                    disabled={busy}
                    press={async () =>
                      setError(
                        !(await editCourse(g.id, { favourite: !g.favourite })),
                      )
                    }
                  >
                    <Star
                      size={21}
                      color={g.favourite ? c.you : c.sub}
                      fill={g.favourite ? c.you : "none"}
                    />
                  </Button>
                </Row>
                <Button
                  label={
                    g.name +
                    ", latest " +
                    clock(latest.duration) +
                    ", best " +
                    clock(g.best) +
                    ", view attempts and best splits"
                  }
                  press={() => openCourse(g.id)}
                  style={{
                    flexDirection: "row",
                    gap: 12,
                    borderTopWidth: 1,
                    borderTopColor: c.line,
                  }}
                >
                  <T weight="semi" style={{ flex: 1 }}>
                    Latest {clock(latest.duration)}
                  </T>
                  {g.runs.length > 1 && (
                    <T color={c.you} weight="bold">
                      PB {clock(g.best)}
                    </T>
                  )}
                  <ChevronRight size={18} color={c.sub} />
                </Button>
                {plan && (
                  <Action
                    kind="ghost"
                    label={"Target " + clock(plan.goal)}
                    press={() => openCourse(g.id, true)}
                  />
                )}
              </Card>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}
