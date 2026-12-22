import { useMemo } from "react";
import {
  View,
  Modal,
  Pressable,
  FlatList,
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
import { Split } from "../engine/analysis";
import {
  splitLengths,
  rangeLabel,
  changeLabel,
  preciseTime,
  leadLabel,
} from "../engine/stretch";
import { clock } from "../engine/race";
import { Button, T, Row, useTheme } from "../ui/theme";
import { GapChart, type GapChartProps } from "./GapChart";
import { CustomStretch } from "./CustomStretch";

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
}: GapChartProps & {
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
