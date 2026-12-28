import { useMemo } from "react";
import { View } from "react-native";
import { useLibrary } from "../library/session";
import { useUnits } from "../ui/Appearance";
import { Row, T, useTheme } from "../ui/theme";
import { shoeTotals, type ShoeTotal } from "./gear";

export function useShoeTotals() {
  const { gear, runs } = useLibrary();
  return useMemo(() => shoeTotals(gear, runs), [gear, runs]);
}

export function Wear({
  item,
  detail = false,
}: {
  item: ShoeTotal;
  detail?: boolean;
}) {
  const { shoe, distance, wear } = item;
  const c = useTheme(),
    u = useUnits();
  const color = shoe.retired ? c.sub : wear >= 1 ? c.warning : c.you;
  const remaining = shoe.limit - distance;
  return (
    <View style={{ gap: 9 }}>
      <Row style={{ flexWrap: "wrap", gap: 5 }}>
        <T weight="semi" size={15}>
          {detail
            ? "Limit " + u.distance(shoe.limit, 1)
            : u.number(distance, 1) + " / " + u.distance(shoe.limit, 1)}
        </T>
        <T color={color} weight="bold">
          {wear >= 1 && !shoe.retired
            ? "Check shoes"
            : Math.floor(100 * wear) + "%"}
        </T>
      </Row>
      <View
        style={{
          backgroundColor: c.line,
          borderRadius: 8,
          height: detail ? 12 : 8,
        }}
      >
        <View
          style={{
            width: (Math.min(1, wear) * 100 + "%") as `${number}%`,
            height: "100%",
            backgroundColor: color,
            borderRadius: 8,
          }}
        />
      </View>
      {detail && (
        <T color={color} weight="semi" size={16}>
          {remaining === 0
            ? "Distance limit reached"
            : u.distance(Math.abs(remaining), 1) +
              (remaining > 0 ? " remaining" : " over the limit")}
        </T>
      )}
    </View>
  );
}
