import { useMemo, useState } from "react";
import { View, Pressable } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { Card, IconButton, Row, T, useTheme } from "../ui/theme";

export function Calendar({
  rows,
  day,
  select,
}: {
  rows: { day: number }[];
  day?: number;
  select: (d?: number) => void;
}) {
  const c = useTheme();
  const [month, set] = useState(
    () => new Date(day ?? rows[0]?.day ?? Date.now()),
  );
  const days = useMemo(() => new Set(rows.map((r) => r.day)), [rows]);
  const y = month.getFullYear(),
    m = month.getMonth();
  function move(delta: number) {
    set(new Date(y, m + delta, 1));
    select(undefined);
  }
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  return (
    <Card style={{ padding: 10 }}>
      <Row>
        <IconButton
          label="Previous month"
          icon={ChevronLeft}
          press={() => move(-1)}
        />
        <T weight="bold">
          {month.toLocaleDateString("en-AU", {
            month: "long",
            year: "numeric",
          })}
        </T>
        <IconButton
          label="Next month"
          icon={ChevronRight}
          press={() => move(1)}
        />
      </Row>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {Array.from("MTWTFSS", (s, i) => (
          <T
            key={i}
            style={{ width: "14.28%", textAlign: "center", paddingVertical: 5 }}
            color={c.sub}
          >
            {s}
          </T>
        ))}
        {Array.from(
          { length: offset + new Date(y, m + 1, 0).getDate() },
          (_, i) => {
            const n = i - offset + 1,
              d = new Date(y, m, n).getTime(),
              active = n > 0 && days.has(d);
            if (n < 1) return <View key={i} style={{ width: "14.28%" }} />;
            return (
              <Pressable
                accessibilityLabel={
                  new Date(d).toLocaleDateString("en-AU") +
                  (active ? ", runs available" : "")
                }
                key={i}
                accessibilityRole="button"
                accessibilityState={{ selected: day === d, disabled: !active }}
                disabled={!active}
                onPress={() => select(day === d ? undefined : d)}
                style={{
                  width: "14.28%",
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 22,
                  backgroundColor: day === d ? c.you : "transparent",
                }}
              >
                {n > 0 && (
                  <T
                    color={day === d ? c.onAccent : active ? c.you : c.sub}
                    weight={active ? "bold" : "body"}
                  >
                    {n}
                  </T>
                )}
                {active && (
                  <View
                    style={{
                      position: "absolute",
                      bottom: 4,
                      width: 5,
                      height: 5,
                      borderRadius: 4,
                      backgroundColor: day === d ? c.onAccent : c.you,
                    }}
                  />
                )}
              </Pressable>
            );
          },
        )}
      </View>
    </Card>
  );
}
