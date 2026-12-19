import { useMemo, useState, useId } from "react";
import {
  View,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  PanResponder,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChartNoAxesColumn,
  ChevronDown,
  ChevronUp,
  Play,
} from "lucide-react-native";
import Svg, {
  Line,
  Polyline,
  Polygon,
  Circle,
  Defs,
  LinearGradient,
  Stop,
} from "react-native-svg";
import { Analysis, Split, signed, splitClocks, turningPoint } from "./analysis";
import { Run, clock } from "./race";
import { Button, T, Row, useTheme } from "./theme";

type Props = {
  analysis: Analysis;
  clip?: Split;
  run: Run;
  distance: number;
  gap: number;
  seek: (d: number) => void;
};
function GapChart({
  analysis,
  run,
  distance,
  gap,
  seek,
  compact,
}: Props & { compact?: boolean }) {
  const c = useTheme();
  const [width, resize] = useState(1);
  const h = compact ? 56 : 84;
  const gradient = "gap" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const { line, y, top, bottom } = useMemo(() => {
    const top = Math.max(5, Math.ceil(Math.max(...analysis.values))),
      bottom = Math.min(-5, Math.floor(Math.min(...analysis.values)));
    const y = (v: number) => 8 + ((top - v) / (top - bottom)) * (h - 16);
    const line = analysis.values
      .map((v, i) => (width * i) / (analysis.values.length - 1) + "," + y(v))
      .join(" ");
    return { line, y, top, bottom };
  }, [analysis, width, h]);
  const x = (distance / run.distance) * width;
  const colour = gap < 0 ? c.ghost : c.you;
  const toDistance = (px: number) =>
    seek(run.distance * Math.max(0, Math.min(1, px / width)));
  return (
    <View>
      <Row>
        <T display size={22}>
          Time gap
        </T>
        <T size={12} color={colour}>
          {signed(gap)} at {(distance / 1000).toFixed(2)} km
        </T>
      </Row>
      <Row style={{ marginTop: 6 }}>
        <View
          style={{
            width: 50,
            height: h,
            justifyContent: "space-between",
            paddingVertical: 2,
          }}
        >
          <T color={c.you} size={11}>
            {signed(top)}
          </T>
          <T color={c.ghost} size={11}>
            {signed(bottom)}
          </T>
        </View>
        <View
          style={{ flex: 1, height: h }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Course distance"
          accessibilityValue={{
            min: 0,
            max: Math.ceil(run.distance),
            now: Math.round(distance),
            text: Math.round(distance) + " metres",
          }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) =>
            seek(
              distance +
                (e.nativeEvent.actionName === "increment" ? 100 : -100),
            )
          }
          onLayout={(e) => resize(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => toDistance(e.nativeEvent.locationX)}
          onResponderMove={(e) => toDistance(e.nativeEvent.locationX)}
        >
          <View pointerEvents="none">
            <Svg height={h} width={width}>
              <Defs>
                <LinearGradient
                  id={gradient}
                  gradientUnits="userSpaceOnUse"
                  x1={0}
                  x2={0}
                  y1={0}
                  y2={h}
                >
                  <Stop offset={0} stopColor={c.you} />
                  <Stop offset={y(0) / h} stopColor={c.you} />
                  <Stop offset={y(0) / h} stopColor={c.ghost} />
                  <Stop offset={1} stopColor={c.ghost} />
                </LinearGradient>
              </Defs>
              {analysis.splits.map((s) => (
                <Line
                  key={s.index}
                  x1={(width * s.from) / run.distance}
                  x2={(width * s.from) / run.distance}
                  y1={6}
                  y2={h - 6}
                  stroke={c.line}
                />
              ))}
              <Polygon
                points={"0," + y(0) + " " + line + " " + width + "," + y(0)}
                fill={"url(#" + gradient + ")"}
                opacity={0.12}
              />
              <Line
                x1={0}
                x2={width}
                y1={y(0)}
                y2={y(0)}
                stroke={c.sub}
                strokeDasharray="4 4"
              />
              <Polyline
                points={line}
                fill="none"
                stroke={"url(#" + gradient + ")"}
                strokeWidth={2.4}
                strokeLinejoin="round"
              />
              <Line
                x1={x}
                x2={x}
                y1={0}
                y2={h}
                stroke={c.ink}
                strokeWidth={1.5}
              />
              <Circle
                cx={Math.max(5, Math.min(width - 5, x))}
                cy={y(gap)}
                r={4.5}
                fill={colour}
                stroke={c.ink}
                strokeWidth={2}
              />
            </Svg>
          </View>
        </View>
      </Row>
      <Row style={{ marginLeft: 50 }}>
        <T color={c.sub} size={11}>
          0 km
        </T>
        <T color={c.sub} size={11}>
          Drag to seek
        </T>
        <T color={c.sub} size={11}>
          {(run.distance / 1000).toFixed(2)} km
        </T>
      </Row>
    </View>
  );
}
export function AnalysisSheet({
  replay,
  open,
  close,
  show,
  ...props
}: Props & {
  replay: (s: Split) => void;
  open: boolean;
  close: () => void;
  show: () => void;
}) {
  const { analysis, run, distance } = props;
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    { height, width: screenWidth, fontScale } = useWindowDimensions();
  const active =
    props.clip ??
    analysis.splits.find((s) => distance < s.to) ??
    analysis.splits[analysis.splits.length - 1];
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8,
        onPanResponderRelease: (_, g) => {
          if (g.dy > 22) close();
          if (g.dy < -22) show();
        },
      }),
    [show, close],
  );
  function highlight(s: Split, title: string) {
    const tint = s.gain > 0 ? c.you : c.ghost;
    return (
      <Button
        label={title + ", replay kilometre " + (s.index + 1)}
        press={() => replay(s)}
        style={{
          backgroundColor: c.bg,
          flex: screenWidth / fontScale < 340 ? undefined : 1,
          borderRadius: 16,
          padding: 12,
          alignItems: "stretch",
          gap: 6,
        }}
      >
        <T color={c.sub} size={12}>
          {title}
        </T>
        <Row>
          <T display size={29} color={tint}>
            {signed(s.gain)}
          </T>
          <Play size={15} color={tint} fill={tint} />
        </Row>
        <T size={12}>KM {s.index + 1}</T>
      </Button>
    );
  }
  return (
    <>
      <View {...pan.panHandlers}>
        <Button
          label="Race analysis"
          press={show}
          style={{ alignItems: "stretch", minHeight: 48 }}
        >
          <Row>
            <Row style={{ gap: 8 }}>
              <ChartNoAxesColumn size={19} color={c.you} />
              <T size={15}>Race analysis</T>
            </Row>
            <Row style={{ gap: 6 }}>
              <T color={c.sub} size={12}>
                Split {active.index + 1}
              </T>
              <ChevronUp size={18} color={c.ink} />
            </Row>
          </Row>
        </Button>
      </View>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={close}
      >
        <View
          style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}
        >
          <Pressable
            accessibilityLabel="Dismiss analysis"
            style={{
              ...StyleSheet.absoluteFill,
              backgroundColor: c.bg,
              opacity: 0.55,
            }}
            onPress={close}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 540,
              maxHeight: height - insets.top - 8,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              backgroundColor: c.panel,
              paddingHorizontal: 16,
              paddingBottom: insets.bottom + 4,
            }}
          >
            <View {...pan.panHandlers} style={{ paddingTop: 10 }}>
              <View
                style={{
                  width: 36,
                  height: 4,
                  alignSelf: "center",
                  borderRadius: 4,
                  backgroundColor: c.sub,
                  opacity: 0.5,
                  marginBottom: 6,
                }}
              />
              <Row>
                <T display size={32}>
                  Race analysis
                </T>
                <Button label="Collapse analysis" press={close}>
                  <ChevronDown color={c.ink} />
                </Button>
              </Row>
            </View>
            <ScrollView
              contentContainerStyle={{ paddingTop: 8, paddingBottom: 8 }}
              indicatorStyle="white"
            >
              <GapChart {...props} />
              <T
                color={c.ink}
                size={14}
                style={{ marginTop: 14, lineHeight: 21 }}
              >
                {turningPoint(analysis)}
              </T>
              <Row
                style={{
                  gap: 14,
                  marginVertical: 16,
                  flexDirection:
                    screenWidth / fontScale < 340 ? "column" : "row",
                  alignItems: "stretch",
                }}
              >
                {analysis.best && highlight(analysis.best, "Biggest gain")}
                {analysis.worst && highlight(analysis.worst, "Biggest loss")}
              </Row>
              <T display size={24}>
                Replay a split
              </T>
              <T color={c.sub} size={12} style={{ marginTop: 3 }}>
                Change shows time gained or lost in that split.
              </T>
              <Row style={{ paddingVertical: 10, paddingHorizontal: 9 }}>
                {["GPS km", "You", "Ghost", "Change"].map((v, j) => (
                  <T
                    key={v}
                    size={12}
                    color={j === 1 ? c.you : j === 2 ? c.ghost : c.sub}
                    style={{
                      flex: 1,
                      textAlign: j ? "right" : "left",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {v}
                  </T>
                ))}
              </Row>
              {analysis.splits.map((s) => (
                <Button
                  key={s.index}
                  label={"Replay split " + (s.index + 1)}
                  press={() => replay(s)}
                  style={{
                    minHeight: 44,
                    alignItems: "stretch",
                    paddingHorizontal: 9,
                    borderRadius: 10,
                    backgroundColor: s === active ? c.terrain : undefined,
                    borderLeftWidth: 3,
                    borderLeftColor: s === active ? c.you : "transparent",
                    paddingLeft: 6,
                  }}
                >
                  <Row>
                    {[
                      (s.to / 1000).toFixed(2),
                      ...splitClocks(s),
                      signed(s.gain),
                    ].map((v, j) => (
                      <T
                        key={j}
                        size={14}
                        style={{
                          flex: 1,
                          textAlign: j ? "right" : "left",
                          fontVariant: ["tabular-nums"],
                        }}
                        color={j === 3 ? (s.gain < 0 ? c.ghost : c.you) : c.ink}
                      >
                        {v}
                      </T>
                    ))}
                  </Row>
                </Button>
              ))}
              <Row
                style={{
                  borderTopWidth: 1,
                  borderColor: c.line,
                  padding: 9,
                  paddingVertical: 12,
                }}
              >
                {[
                  "Total",
                  clock(run.duration),
                  clock(
                    run.duration + analysis.values[analysis.values.length - 1],
                  ),
                  signed(analysis.values[analysis.values.length - 1]),
                ].map((v, i) => (
                  <T
                    key={i}
                    style={{
                      flex: 1,
                      textAlign: i ? "right" : "left",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {v}
                  </T>
                ))}
              </Row>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
export { GapChart };
