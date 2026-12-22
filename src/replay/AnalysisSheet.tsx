import { useMemo, useState, useId } from "react";
import {
  View,
  Modal,
  Pressable,
  FlatList,
  TextInput,
  Keyboard,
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
  Rect,
} from "react-native-svg";
import { Analysis, Split, signed } from "../engine/analysis";
import {
  splitLengths,
  rangeLabel,
  changeLabel,
  preciseTime,
  leadLabel,
} from "../engine/stretch";
import Slider from "@react-native-community/slider";
import { Run, clock } from "../engine/race";
import { Button, T, Row, useTheme } from "../ui/theme";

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
  clip: propsClip,
}: Props) {
  const c = useTheme();
  const [width, resize] = useState(1);
  const h = 84;
  const gradient = "gap" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const { line, y, top, bottom } = useMemo(() => {
    const top = Math.max(5, Math.ceil(Math.max(...analysis.values))),
      bottom = Math.min(-5, Math.floor(Math.min(...analysis.values)));
    const y = (v: number) => 8 + ((top - v) / (top - bottom)) * (h - 16);
    const line = analysis.values
      .map((v, i) => (width * i) / (analysis.values.length - 1) + "," + y(v))
      .join(" ");
    return { line, y, top, bottom };
  }, [analysis, width]);
  const x = (distance / run.distance) * width;
  const colour = gap < 0 ? c.ghost : c.you;
  const toDistance = (px: number) =>
    seek(run.distance * Math.max(0, Math.min(1, px / width)));
  return (
    <View>
      <Row>
        <T display size={22}>
          Cumulative lead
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
              {propsClip && (
                <Rect
                  x={(width * propsClip.from) / run.distance}
                  y={0}
                  width={
                    (width * (propsClip.to - propsClip.from)) / run.distance
                  }
                  height={h}
                  fill={c.ink}
                  opacity={0.12}
                />
              )}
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
  composite,
  replay,
  choose,
  length,
  setLength,
  custom,
  open,
  close,
  show,
  ...props
}: Props & {
  composite?: boolean;
  replay: (s: Split) => void;
  choose: (s: Split) => void;
  length: number;
  setLength: (n: number) => void;
  custom: (a: number, b: number) => void;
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
    const tint = s.gain > 0 ? c.you : c.warning;
    return (
      <Button
        label={title + ", replay " + rangeLabel(s)}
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
          <T display size={22} color={tint}>
            {changeLabel(s.gain)}
          </T>
          <Play size={15} color={tint} fill={tint} />
        </Row>
        <T size={12}>{rangeLabel(s)}</T>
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
                {props.clip ? "Selected stretch" : "Splits"}
              </T>
              <ChevronUp size={18} color={c.ink} />
            </Row>
          </Row>
        </Button>
      </View>
      {open && (
        <Modal
          visible={open}
          transparent
          animationType="slide"
          onRequestClose={close}
        >
          <View
            style={{
              flex: 1,
              justifyContent: "flex-end",
              alignItems: "center",
            }}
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
                  <Button
                    label="Collapse analysis"
                    style={{ marginRight: -10 }}
                    press={close}
                  >
                    <ChevronDown color={c.ink} />
                  </Button>
                </Row>
              </View>
              <FlatList
                keyboardShouldPersistTaps="handled"
                data={analysis.splits}
                keyExtractor={(s) => String(s.index)}
                initialNumToRender={12}
                contentContainerStyle={{ paddingBottom: 16 }}
                ListHeaderComponent={
                  <>
                    <Row style={{ marginVertical: 8, gap: 4 }}>
                      {splitLengths.map((n) => (
                        <Pressable
                          key={n}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: length === n }}
                          accessibilityLabel={
                            n === 1000
                              ? "1 kilometre splits"
                              : n + " metre splits"
                          }
                          onPress={() => setLength(n)}
                          style={{
                            minHeight: 44,
                            flex: 1,
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 12,
                            backgroundColor: length === n ? c.you : c.bg,
                          }}
                        >
                          <T color={length === n ? c.onAccent : c.ink}>
                            {n === 1000 ? "1 km" : n + " m"}
                          </T>
                        </Pressable>
                      ))}
                    </Row>
                    <GapChart {...props} />
                    {composite && (
                      <T color={c.sub} size={12}>
                        Ghost combines fastest shared route sections, usually 1
                        km. Smaller splits can still show gains.
                      </T>
                    )}
                    {run.warning && (
                      <T color={c.warning} size={12}>
                        {run.warning} Stretch times are interpolated estimates.
                      </T>
                    )}
                    <Row
                      style={{ gap: 12, marginVertical: 12, flexWrap: "wrap" }}
                    >
                      {analysis.worst ? (
                        highlight(
                          analysis.worst,
                          "Costliest " +
                            Math.min(length, Math.round(run.distance)) +
                            " m",
                        )
                      ) : (
                        <T color={c.sub}>
                          No time lost over this window length.
                        </T>
                      )}
                    </Row>
                    <T color={c.sub} size={12}>
                      Rolling search includes stretches across split boundaries.
                    </T>
                    <CustomStretch active={active} run={run} custom={custom} />
                    <View style={{ paddingVertical: 12, gap: 5 }}>
                      <T display size={23}>
                        {rangeLabel(active)}
                      </T>
                      <T>
                        You {preciseTime(active.elapsed)} | Ghost{" "}
                        {preciseTime(active.ghost)}
                      </T>
                      <T
                        color={
                          Math.abs(active.gain) < 0.05
                            ? c.sub
                            : active.gain > 0
                              ? c.you
                              : c.warning
                        }
                      >
                        {changeLabel(active.gain)} in this stretch
                      </T>
                      <T color={c.sub} size={12}>
                        Lead: {leadLabel(active.before)} to{" "}
                        {leadLabel(active.after)}
                      </T>
                      <Button
                        label={"Replay selected stretch " + rangeLabel(active)}
                        press={() => replay(active)}
                        style={{ backgroundColor: c.you, borderRadius: 12 }}
                      >
                        <T color={c.onAccent}>Replay stretch</T>
                      </Button>
                    </View>
                    <T display size={24}>
                      Select a split
                    </T>
                    <T color={c.sub} size={12}>
                      Change is gained (+) or lost (-) within each split.
                    </T>
                    <Row style={{ paddingVertical: 10, paddingHorizontal: 9 }}>
                      {["To km", "You", "Ghost", "Change s"].map((v, j) => (
                        <T
                          key={v}
                          size={12}
                          color={c.sub}
                          style={{ flex: 1, textAlign: j ? "right" : "left" }}
                        >
                          {v}
                        </T>
                      ))}
                    </Row>
                  </>
                }
                renderItem={({ item: s }) => (
                  <Button
                    label={
                      rangeLabel(s) +
                      ", you " +
                      preciseTime(s.elapsed) +
                      ", ghost " +
                      preciseTime(s.ghost) +
                      ", " +
                      changeLabel(s.gain)
                    }
                    press={() => choose(s)}
                    style={{
                      alignItems: "stretch",
                      padding: 9,
                      minHeight: 52,
                      borderRadius: 10,
                      backgroundColor:
                        s.from === active.from && s.to === active.to
                          ? c.terrain
                          : undefined,
                    }}
                  >
                    <Row>
                      {[
                        (s.to / 1000).toFixed(3),
                        preciseTime(s.elapsed),
                        preciseTime(s.ghost),
                        Math.abs(s.gain) < 0.05
                          ? "Level"
                          : (s.gain > 0 ? "+" : "-") +
                            Math.abs(s.gain).toFixed(1),
                      ].map((v, j) => (
                        <T
                          key={j}
                          size={13}
                          color={
                            j === 3
                              ? Math.abs(s.gain) < 0.05
                                ? c.sub
                                : s.gain > 0
                                  ? c.you
                                  : c.warning
                              : c.ink
                          }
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
                    <T size={11} color={c.sub} style={{ textAlign: "right" }}>
                      Lead {leadLabel(s.after)}
                    </T>
                  </Button>
                )}
                ListFooterComponent={
                  <T size={12} color={c.sub} style={{ marginTop: 12 }}>
                    Finish: You {clock(run.duration)} | Ghost{" "}
                    {clock(run.duration + analysis.values[200])} to{" "}
                    {leadLabel(analysis.values[200])}
                  </T>
                }
              />
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}
export { GapChart };

function CustomStretch({
  active,
  run,
  custom,
}: {
  active: Split;
  run: Run;
  custom: (a: number, b: number) => void;
}) {
  const c = useTheme();
  const [editing, edit] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <Button
        label="Select custom stretch"
        press={() => {
          edit(!editing);
          setFrom(String(Math.round(active.from)));
          setTo(String(Math.round(active.to)));
        }}
      >
        <T color={c.you}>
          {editing ? "Hide custom controls" : "Select custom stretch"}
        </T>
      </Button>
      {editing && (
        <>
          <T size={12} color={c.sub}>
            Enter course metres or adjust the endpoints.
          </T>
          <Row style={{ gap: 12, alignItems: "flex-end" }}>
            {[
              { value: from, setter: setFrom, label: "Start metres" },
              { value: to, setter: setTo, label: "End metres" },
            ].map(({ value, setter, label }) => (
              <View key={label} style={{ flex: 1, gap: 4 }}>
                <T size={12} color={c.sub}>
                  {label}
                </T>
                <TextInput
                  accessibilityLabel={label}
                  keyboardType="decimal-pad"
                  value={value}
                  onChangeText={setter}
                  style={{
                    color: c.ink,
                    backgroundColor: c.bg,
                    padding: 12,
                    borderRadius: 8,
                    minHeight: 48,
                  }}
                />
              </View>
            ))}
          </Row>
          <Button
            label="Apply custom stretch"
            press={() => {
              const a = Number(from),
                b = Number(to);
              if (
                !from.trim() ||
                !to.trim() ||
                !Number.isFinite(a) ||
                !Number.isFinite(b) ||
                a < 0 ||
                b > Math.ceil(run.distance) ||
                b <= a
              ) {
                setError("Enter a start before the end, within the course.");
                return;
              }
              setError("");
              Keyboard.dismiss();
              custom(a, b);
            }}
          >
            <T color={c.you}>Apply stretch</T>
          </Button>
          {!!error && <T color={c.warning}>{error}</T>}
          <T size={12}>Start {Math.round(active.from)} m</T>
          <Slider
            accessibilityLabel="Stretch start"
            minimumValue={0}
            maximumValue={run.distance}
            step={1}
            value={active.from}
            onValueChange={(v) => {
              custom(Math.min(v, active.to - 1), active.to);
              setFrom(String(Math.round(Math.min(v, active.to - 1))));
              setTo(String(Math.round(active.to)));
            }}
            minimumTrackTintColor={c.you}
            thumbTintColor={c.you}
            style={{ height: 44 }}
          />
          <T size={12}>End {Math.round(active.to)} m</T>
          <Slider
            accessibilityLabel="Stretch end"
            minimumValue={0}
            maximumValue={run.distance}
            step={1}
            value={active.to}
            onValueChange={(v) => {
              custom(active.from, Math.max(active.from + 1, v));
              setFrom(String(Math.round(active.from)));
              setTo(String(Math.round(Math.max(active.from + 1, v))));
            }}
            minimumTrackTintColor={c.you}
            thumbTintColor={c.you}
            style={{ height: 44 }}
          />
        </>
      )}
    </View>
  );
}
