import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, ScrollView, View } from "react-native";
import { CheckCircle2, Circle } from "lucide-react-native";
import { identity, indoorLabel } from "../engine/recording";
import { shoeHistory, toggleRuns, type Filter } from "../gear/history";
import { useLibrary } from "../library/session";
import { count, runLabels } from "../library/runLabel";
import { Screen } from "../ui/Screen";
import {
  ScreenHeader,
  ReturnToLibrary,
  useScreenLayout,
} from "../ui/ScreenHeader";
import { useUnits } from "../ui/Appearance";
import { confirm } from "../ui/haptics";
import {
  Action,
  Button,
  Loading,
  Row,
  Segmented,
  T,
  useTheme,
} from "../ui/theme";

const filters: Filter[] = ["Unassigned", "Other pairs", "This pair"];
export default function ShoeRuns() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { gear, runs, editGear, busy } = useLibrary();
  const shoe = gear.shoes.find((s) => s.id === id);
  const c = useTheme(),
    layout = useScreenLayout(),
    u = useUnits();
  const [filter, setFilter] = useState<Filter>(() =>
    runs.some((r) => !gear.assignments[identity(r)])
      ? "Unassigned"
      : runs.some((r) => gear.assignments[identity(r)] !== id)
        ? "Other pairs"
        : "This pair",
  );
  const [year, setYear] = useState<number>();
  const [selected, select] = useState(new Set<string>());
  const [error, fail] = useState(false);
  const { years, rows, matches } = useMemo(
    () => shoeHistory(runs, gear, id, filter, year),
    [runs, gear, id, filter, year],
  );
  if (!shoe || shoe.retired) return busy ? <Loading /> : <ReturnToLibrary />;
  const chosen = matches.filter((r) => selected.has(identity(r)));
  const distance = chosen.reduce((total, r) => total + r.distance, 0);
  const clear = filter === "This pair";
  const all = chosen.length === matches.length;
  function changeYear(y?: number) {
    setYear(y);
    select(new Set());
    fail(false);
  }
  async function save() {
    if (!chosen.length || busy) return;
    if (
      await editGear({
        action: "assign",
        id: clear ? null : id,
        runIds: chosen.map(identity),
      })
    ) {
      confirm();
      router.back();
    } else fail(true);
  }
  return (
    <Screen>
      <View style={{ ...layout, flex: 1, gap: 10, paddingBottom: 12 }}>
        <ScreenHeader title="Assign runs" subtitle={shoe.name} />
        <Segmented
          role="tab"
          value={filter}
          options={filters.map((value) => ({ value, text: value }))}
          change={(value) => {
            setFilter(value);
            changeYear();
          }}
        />
        {years.length > 1 && (
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {[undefined, ...years].map((y) => (
                <Action
                  key={y ?? "all"}
                  kind={y === year ? "secondary" : "plain"}
                  label={y ? String(y) : "All years"}
                  selected={y === year}
                  press={() => changeYear(y)}
                />
              ))}
            </ScrollView>
          </View>
        )}
        {matches.length > 0 && (
          <Row>
            <T color={c.sub}>{count(matches.length, "run")}</T>
            <Action
              kind="plain"
              label={all ? "Deselect all" : "Select all"}
              press={() =>
                select(all ? new Set() : new Set(matches.map(identity)))
              }
            />
          </Row>
        )}
        <FlatList
          key={filter + year}
          style={{ flex: 1 }}
          data={rows}
          keyExtractor={(item) => ("run" in item ? item.id : item.label)}
          ListEmptyComponent={
            <View>
              <T
                color={c.sub}
                style={{ paddingVertical: 24, textAlign: "center" }}
              >
                {filter === "Unassigned"
                  ? "All saved runs have shoes."
                  : clear
                    ? "No runs assigned to this pair."
                    : "No runs with other pairs."}
              </T>
            </View>
          }
          renderItem={({ item }) => {
            if (!("run" in item)) {
              const checked = item.ids.every((key) => selected.has(key));
              return (
                <Button
                  label={item.label}
                  selected={checked}
                  press={() => select(toggleRuns(selected, item.ids))}
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignContent: "center",
                    gap: 6,
                    justifyContent: "space-between",
                    backgroundColor: c.panel,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                  }}
                >
                  <T weight="semi" size={15}>
                    {item.label}
                  </T>
                  <T weight="semi" color={c.you}>
                    {checked ? "Deselect" : "Select month"}
                  </T>
                </Button>
              );
            }
            const { run, id: key, pair } = item;
            const { title, subtitle } = runLabels(run);
            const checked = selected.has(key);
            const Mark = checked ? CheckCircle2 : Circle;
            const detail = [
              subtitle,
              indoorLabel(run),
              filter === "Other pairs" && pair,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <Button
                label={[title, detail, u.distance(run.distance)]
                  .filter(Boolean)
                  .join(", ")}
                selected={checked}
                press={() => select(toggleRuns(selected, [key]))}
                style={{
                  flexDirection: "row",
                  paddingHorizontal: 8,
                  paddingVertical: 12,
                  minHeight: 65,
                  gap: 12,
                  borderColor: c.line,
                  borderBottomWidth: 1,
                }}
              >
                <Mark size={21} color={checked ? c.you : c.sub} />
                <View style={{ flex: 1, gap: 3 }}>
                  <T weight="semi" size={16}>
                    {title}
                  </T>
                  {!!detail && (
                    <T size={13} color={c.sub}>
                      {detail}
                    </T>
                  )}
                </View>
                <T weight="semi">{u.distance(run.distance)}</T>
              </Button>
            );
          }}
        />
        {error && (
          <T color={c.warning}>Couldn’t update these runs. Try again.</T>
        )}
        {filter === "Other pairs" && chosen.length > 0 && (
          <T color={c.warning}>Replaces the shoes on the selected runs.</T>
        )}
        <Action
          kind="primary"
          label={
            chosen.length
              ? (clear
                  ? "Unassign "
                  : filter === "Other pairs"
                    ? "Move "
                    : "Assign ") +
                count(chosen.length, "run") +
                " · " +
                u.distance(distance, 1)
              : "Select runs"
          }
          disabled={busy || !chosen.length}
          loading={busy}
          style={{ opacity: chosen.length ? 1 : 0.5 }}
          press={() => void save()}
        />
      </View>
    </Screen>
  );
}
