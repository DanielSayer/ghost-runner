import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import Svg, { Line, Rect, Polyline, Circle, Text } from "react-native-svg";
import { useTheme, T, Row } from "../ui/theme";
import { useContentWidth } from "../ui/ScreenHeader";
import { useWidth } from "../ui/useWidth";

type Value = number | undefined;
export function Plot({
  values,
  other,
  legend,
  labels,
  format,
  line = false,
  faster = false,
  compact = false,
  scoreboard,
}: {
  values: Value[];
  other?: Value[];
  legend?: string;
  labels: string[];
  format: (n: number) => string;
  line?: boolean;
  faster?: boolean;
  compact?: boolean;
  scoreboard?: { index: number; select: (index: number) => void };
}) {
  const c = useTheme(),
    { width, onLayout } = useWidth(useContentWidth() - 32);
  const [pick, setPick] = useState<number>();
  const set = scoreboard?.select ?? setPick;
  const n = values.length,
    latest = values.reduce<number>(
      (last, v, i) => (v === undefined ? last : i),
      -1,
    ),
    index = Math.min(
      scoreboard?.index ?? pick ?? (latest < 0 ? n - 1 : latest),
      n - 1,
    );
  const touch = useRef({ x: 0, y: 0 });
  const all = [...values, ...(compact ? [] : (other ?? []))].filter(
    (v): v is number => v !== undefined,
  );
  const low = faster ? Math.max(0, Math.floor(Math.min(...all) * 0.97)) : 0;
  const high = Math.max(low + 1, ...all) * (faster ? 1.03 : 1);
  const left = scoreboard ? 0 : compact ? 6 : 60,
    span = Math.max(1, width - left - 6),
    step = span / (line ? Math.max(1, n - 1) : n);
  const x = (i: number) => left + (line && n > 1 ? i : i + 0.5) * step,
    y = (v: number) =>
      faster
        ? (compact ? 6 : 15) + ((v - low) / (high - low)) * (compact ? 66 : 100)
        : 115 - ((v - low) / (high - low)) * 100;
  const select = (pos: number) =>
    set(Math.min(n - 1, Math.max(0, Math.round((pos - x(0)) / step))));
  const show = (v: Value) => (v === undefined ? "—" : format(v));
  const series = (data: Value[], color: string, dashed = false) => {
    const chunks: string[][] = [[]];
    data.forEach((v, i) => {
      if (v === undefined) chunks.push([]);
      else chunks.at(-1)!.push(x(i) + "," + y(v));
    });
    return (
      <>
        {chunks.map((p, i) =>
          p.length > 1 ? (
            <Polyline
              key={i}
              points={p.join(" ")}
              stroke={color}
              strokeWidth={2.5}
              fill="none"
              strokeDasharray={dashed ? "5 4" : undefined}
            />
          ) : null,
        )}
        {data.map((v, i) =>
          v !== undefined && (n <= 15 || index === i) ? (
            <Circle
              key={i}
              cx={x(i)}
              cy={y(v)}
              r={index === i ? 4 : 2.5}
              fill={color}
            />
          ) : null,
        )}
      </>
    );
  };
  if (!all.length) return <T color={c.sub}>No matching recordings.</T>;
  const title = labels[index] + " · " + show(values[index]);
  if (faster && values.filter((v) => v !== undefined).length < 2)
    return (
      <View style={{ gap: 5 }}>
        {latest >= 0 && (
          <T display size={22} color={c.you}>
            {title}
          </T>
        )}
        {other?.[index] !== undefined && (
          <T color={c.ghost}>
            {legend} · {show(other[index])}
          </T>
        )}
        <T color={c.sub}>
          {latest < 0
            ? "No qualifying runs this year."
            : "Trend available with another month of runs."}
        </T>
      </View>
    );
  return (
    <View onLayout={onLayout} style={{ gap: 4 }}>
      {!scoreboard && (
        <Row
          style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 4 }}
        >
          <T weight="bold" color={c.you}>
            {title}
          </T>
          {other && (
            <T color={c.ghost}>
              {legend} · {show(other[index])}
            </T>
          )}
        </Row>
      )}
      {faster && !compact && (
        <T size={12} color={c.sub}>
          Faster ↑
        </T>
      )}
      <Pressable
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={
          title + (other ? ", " + legend + " " + show(other[index]) : "")
        }
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          set(
            Math.min(
              n - 1,
              Math.max(
                0,
                index + (e.nativeEvent.actionName === "increment" ? 1 : -1),
              ),
            ),
          )
        }
        onPress={(e) => select(e.nativeEvent.locationX)}
        onTouchStart={({ nativeEvent: e }) => {
          touch.current = { x: e.pageX, y: e.pageY };
        }}
        onTouchMove={({ nativeEvent: e }) => {
          const dx = Math.abs(e.pageX - touch.current.x);
          if (dx > 5 && dx > Math.abs(e.pageY - touch.current.y) * 2)
            select(e.locationX);
        }}
      >
        <Svg pointerEvents="none" width={width} height={compact ? 94 : 142}>
          {(compact
            ? []
            : scoreboard
              ? [high]
              : [low, (high + low) / 2, high]
          ).map((v) => (
            <Line
              key={v}
              x1={left}
              x2={width}
              y1={y(v)}
              y2={y(v)}
              stroke={c.line}
            />
          ))}
          {!scoreboard &&
            !compact &&
            [low, high].map((v) => (
              <Text
                key={v}
                x={left - 6}
                y={y(v) + 4}
                fontSize={10}
                textAnchor="end"
                fill={c.sub}
              >
                {format(v)}
              </Text>
            ))}
          {!scoreboard && !compact && (
            <Line
              x1={x(index)}
              x2={x(index)}
              y1={9}
              y2={116}
              stroke={c.sub}
              opacity={0.45}
            />
          )}
          {line
            ? series(values, c.you)
            : values.map((v, i) =>
                v === undefined ? null : (
                  <Rect
                    key={i}
                    x={x(i) - Math.min(18, step * 0.35)}
                    width={Math.min(36, step * 0.7)}
                    y={y(v)}
                    height={115 - y(v)}
                    rx={3}
                    fill={c.you}
                    opacity={i === index ? 1 : 0.4}
                  />
                ),
              )}
          {other &&
            (scoreboard
              ? other.map((v, i) =>
                  v === undefined ? null : (
                    <Line
                      key={i}
                      x1={x(i) - Math.min(19, step * 0.39)}
                      x2={x(i) + Math.min(19, step * 0.39)}
                      y1={y(v)}
                      y2={y(v)}
                      stroke={c.ghost}
                      strokeWidth={2.5}
                    />
                  ),
                )
              : !compact && series(other, c.ghost, true))}
          {[...new Set([0, Math.floor((n - 1) / 2), n - 1])].map((i) => (
            <Text
              key={i}
              x={
                n < 4 && !compact
                  ? x(i)
                  : i === 0
                    ? left
                    : i === n - 1
                      ? width
                      : x(i)
              }
              textAnchor={
                n < 4 && !compact
                  ? "middle"
                  : i === 0
                    ? "start"
                    : i === n - 1
                      ? "end"
                      : "middle"
              }
              y={compact ? 90 : 136}
              fontSize={11}
              fill={c.sub}
            >
              {labels[i].replace("Week of ", "")}
            </Text>
          ))}
        </Svg>
      </Pressable>
    </View>
  );
}
