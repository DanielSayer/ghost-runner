import { useUnits } from "../ui/Appearance";
import { useMemo } from "react";
import { View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import { Button, Row, T, useTheme } from "../ui/theme";
import { slice } from "./editorSpan";
import { fit, outline } from "../maps/fit";
import { Result, Route, best, duration, formatSegmentDistance } from "./model";
import { count } from "../library/runLabel";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";
import { useSessionSegments } from "../library/session";

function Shape({ route }: { route: Route }) {
  const c = useTheme();
  const { line, start } = useMemo(() => {
    const points = slice(route.source, route.source.points, route);
    const xy = fit(points, 56, 56, 7);
    return { line: outline(points, xy, 180), start: xy(points[0]) };
  }, [route]);
  return (
    <Svg width={56} height={56}>
      <Polyline
        points={line}
        stroke={c.you}
        strokeWidth={2.6}
        fill="none"
        strokeLinejoin="round"
      />
      <Circle
        cx={start[0]}
        cy={start[1]}
        r={4}
        stroke={c.panel}
        strokeWidth={1.5}
        fill={c.ghost}
      />
    </Svg>
  );
}
export function SegmentRow({ result, run }: { result: Result; run?: Run }) {
  const segments = useSessionSegments();
  const { route, efforts } = result;
  const u = useUnits();
  const c = useTheme();
  const local = run ? efforts.filter((e) => e.source === run) : efforts;
  const fastest = best(local);
  const pb = best(efforts);
  const record =
    fastest && pb && Math.round(duration(fastest)) === Math.round(duration(pb));
  const info = [
    !route.name.startsWith(
      formatSegmentDistance(route.to - route.from) + " ",
    ) &&
      !route.name.startsWith(u.distance(route.to - route.from) + " ") &&
      (u.unit === "mi"
        ? u.distance(route.to - route.from)
        : formatSegmentDistance(route.to - route.from)),
    count(local.length, "effort"),
    !run && count(new Set(local.map((e) => e.source)).size, "run"),
  ]
    .filter(Boolean)
    .join(" · ");
  const time = fastest
    ? clock(duration(fastest)) + (record && efforts.length > 1 ? " PB" : "")
    : "";
  return (
    <Button
      label={[route.name, info, time].join(", ")}
      press={() => segments.open(route, run)}
      style={{ backgroundColor: c.panel, borderRadius: c.radius, padding: 12 }}
    >
      <Row style={{ width: "100%", gap: 10 }}>
        <Shape route={route} />
        <View style={{ flex: 1, gap: 3 }}>
          <T weight="bold" size={16}>
            {route.name}
          </T>
          <T size={13} color={c.sub}>
            {info}
          </T>
          {time ? (
            <T size={13} color={record ? c.you : c.sub}>
              {run && local.length > 1 ? "Fastest here · " : ""}
              {time}
            </T>
          ) : null}
        </View>
        <ChevronRight color={c.sub} size={19} />
      </Row>
    </Button>
  );
}
