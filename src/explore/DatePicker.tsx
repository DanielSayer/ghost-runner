import { ChevronLeft, ChevronRight } from "lucide-react-native";
import Slider from "@react-native-community/slider";
import { useMemo, useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Action, Button, Row, Segmented, T, useTheme } from "../ui/theme";
import { ScreenHeader } from "../ui/ScreenHeader";
import { localDay } from "../library/discovery";
import type { Atlas } from "./atlas";
import {
  dayLabel,
  includesDay,
  overlap,
  recentDays,
  span,
  splitDates,
  year,
  type Dates,
  type Period,
} from "./periods";

export function DatePicker({
  atlas,
  dates,
  close,
  apply,
}: {
  atlas: Atlas;
  dates?: Dates;
  close: () => void;
  apply: (d?: Dates) => void;
}) {
  const c = useTheme();
  const days = useMemo(
    () =>
      [...new Set([...atlas.tracks.keys()].map(localDay))].sort(
        (a, b) => a - b,
      ),
    [atlas],
  );
  const years = useMemo(
    () =>
      [...new Set(days.map((d) => new Date(d).getFullYear()))]
        .reverse()
        .map(year),
    [days],
  );
  const [first, setFirst] = useState(dates?.first);
  const [second, setSecond] = useState(dates?.second);
  const [editing, edit] = useState<"A" | "B">("A");
  const [custom, show] = useState(false);
  const selected = editing === "A" ? first : second;
  const update = editing === "A" ? setFirst : setSecond;
  const presets = [recentDays(30), recentDays(90), ...years];
  const conflict = first && second && overlap(first, second);
  const hasRuns = (p: Period) => days.some((d) => includesDay(p, d));
  const empty = (first && !hasRuns(first)) || (second && !hasRuns(second));
  function compare(on: boolean) {
    if (on === !!second) return;
    show(false);
    edit("A");
    if (!on) {
      setSecond(undefined);
      return;
    }
    const pair = splitDates(days);
    setFirst(pair.first);
    setSecond(pair.second);
  }
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: 540,
            alignSelf: "center",
            paddingHorizontal: 16,
            gap: 14,
          }}
        >
          <ScreenHeader title="Map dates" onBack={close} />
          {days.length > 1 && (
            <Segmented
              role="tab"
              value={second ? "compare" : "filter"}
              change={(m) => compare(m === "compare")}
              options={[
                { value: "filter", text: "Filter" },
                { value: "compare", text: "Compare" },
              ]}
            />
          )}
          <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 18 }}>
            {second && first && (
              <View style={{ gap: 6 }}>
                {(
                  [
                    ["A", first],
                    ["B", second],
                  ] as const
                ).map(([key, p]) => (
                  <Button
                    key={key}
                    label={"Edit period " + key}
                    selected={editing === key}
                    press={() => {
                      edit(key);
                      show(false);
                    }}
                    style={{
                      backgroundColor: c.panel,
                      borderRadius: 14,
                      borderColor: editing === key ? c.you : c.panel,
                      borderWidth: 2,
                      padding: 12,
                      flexDirection: "row",
                      gap: 14,
                    }}
                  >
                    <T color={key === "A" ? c.ghost : c.you} weight="bold">
                      {key}
                    </T>
                    <T style={{ flex: 1 }} weight="semi">
                      {p.label}
                    </T>
                  </Button>
                ))}
              </View>
            )}
            <T weight="semi">
              {second ? "Choose period " + editing : "Show runs from"}
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {!second && (
                <Action
                  label="All time"
                  selected={!first}
                  kind={!first ? "ghost" : "secondary"}
                  press={() => {
                    setFirst(undefined);
                    show(false);
                  }}
                />
              )}
              {presets.map((p) => (
                <Action
                  key={p.label}
                  label={p.label}
                  kind={selected?.label === p.label ? "ghost" : "secondary"}
                  selected={selected?.label === p.label}
                  press={() => {
                    update(p);
                    show(false);
                  }}
                />
              ))}
              {days.length > 1 && (
                <Action
                  label="Custom dates"
                  kind={custom ? "ghost" : "secondary"}
                  press={() => {
                    const inside = days.filter(
                      (day) => !selected || includesDay(selected, day),
                    );
                    const range = inside.length ? inside : days;
                    update(span(range[0], range[range.length - 1]));
                    show(true);
                  }}
                />
              )}
            </View>
            {custom && selected && (
              <View
                style={{
                  gap: 8,
                  backgroundColor: c.panel,
                  padding: 14,
                  borderRadius: 18,
                }}
              >
                {(["from", "to"] as const).map((key) => {
                  const position = days.indexOf(selected[key]);
                  const label =
                    key === "from" ? "First run day" : "Last run day";
                  const move = (i: number) => {
                    const day = days[Math.round(i)];
                    update(
                      key === "from"
                        ? span(day, Math.max(day, selected.to))
                        : span(Math.min(day, selected.from), day),
                    );
                  };
                  return (
                    <View key={key}>
                      <Row>
                        <T color={c.sub}>
                          {key === "from" ? "From" : "Through"}
                        </T>
                        <T weight="semi">{dayLabel(selected[key])}</T>
                      </Row>
                      <Row>
                        <Button
                          label={label + ", earlier"}
                          disabled={position <= 0}
                          press={() => move(position - 1)}
                        >
                          <ChevronLeft
                            color={position ? c.ink : c.sub}
                            size={18}
                          />
                        </Button>
                        <Slider
                          accessibilityLabel={label}
                          style={{ flex: 1, height: 46 }}
                          minimumValue={0}
                          maximumValue={days.length - 1}
                          step={1}
                          value={position}
                          minimumTrackTintColor={c.you}
                          maximumTrackTintColor={c.line}
                          thumbTintColor={c.you}
                          onValueChange={move}
                        />
                        <Button
                          label={label + ", later"}
                          disabled={position >= days.length - 1}
                          press={() => move(position + 1)}
                        >
                          <ChevronRight
                            color={position === days.length - 1 ? c.sub : c.ink}
                            size={18}
                          />
                        </Button>
                      </Row>
                    </View>
                  );
                })}
                <T color={c.sub} size={13}>
                  Sliders snap to days with saved runs.
                </T>
              </View>
            )}
          </ScrollView>
          {(conflict || empty) && (
            <T color={c.warning}>
              {conflict
                ? "Choose periods that don’t overlap."
                : "No saved runs in that range."}
            </T>
          )}
          <Action
            kind="primary"
            label={second ? "Compare periods" : "Apply dates"}
            disabled={!!(conflict || empty)}
            press={() => apply(first ? { first, second } : undefined)}
            style={{ marginBottom: 12 }}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
