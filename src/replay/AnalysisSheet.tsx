import { mile, splitLabel } from "../settings/preferences";
import { useUnits } from "../ui/Appearance";
import { useMemo } from "react";
import {
  View,
  FlatList,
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
  changeLabel,
  preciseTime,
  leadLabel,
} from "../engine/stretch";
import { clock } from "../engine/clock";
import {
  Action,
  Button,
  IconButton,
  Segmented,
  T,
  Row,
  useTheme,
} from "../ui/theme";
import { Sheet, type Dismiss } from "../ui/Sheet";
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
  const u = useUnits();
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    { width: screenWidth, fontScale } = useWindowDimensions();
  const active =
    props.clip ??
    analysis.splits.find((s) => distance < s.to) ??
    analysis.splits[analysis.splits.length - 1];
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8,
        onPanResponderRelease: (_, g) => {
          if (g.dy < -22) show();
        },
      }),
    [show],
  );
  function highlight(s: Split, title: string, dismiss: Dismiss) {
    const tint = s.gain > 0 ? c.you : c.warning;
    return (
      <Button
        label={title + ", replay " + u.range(s)}
        press={() => dismiss(() => replay(s))}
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
          <T display size={19} color={tint}>
            {changeLabel(s.gain)}
          </T>
          <Play size={15} color={tint} fill={tint} />
        </Row>
        <T size={12}>{u.range(s)}</T>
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
              <T weight="semi" size={15}>
                Race analysis
              </T>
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
        <Sheet
          close={close}
          header={(dismiss) => (
            <Row>
              <T display size={24}>
                Race analysis
              </T>
              <IconButton
                bare
                label="Collapse analysis"
                icon={ChevronDown}
                press={() => dismiss()}
              />
            </Row>
          )}
        >
          {(dismiss) => (
            <View
              style={{
                flexShrink: 1,
                paddingHorizontal: 16,
                paddingBottom: insets.bottom + 4,
              }}
            >
              <FlatList
                keyboardShouldPersistTaps="handled"
                data={analysis.splits}
                keyExtractor={(s) => String(s.index)}
                initialNumToRender={12}
                contentContainerStyle={{ paddingBottom: 16 }}
                ListHeaderComponent={
                  <>
                    <View style={{ marginTop: 8, marginBottom: 18 }}>
                      <Segmented
                        role="radio"
                        track={c.bg}
                        value={length}
                        change={setLength}
                        options={[...splitLengths, mile].map((n) => ({
                          value: n,
                          text: splitLabel(n),
                          label: splitLabel(n, true),
                        }))}
                      />
                    </View>
                    <GapChart {...props} />
                    {composite && (
                      <T color={c.sub} size={12}>
                        Ghost combines fastest shared route sections, usually 1
                        km. Smaller splits can still show gains.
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
                          dismiss,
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
                      <T display size={19}>
                        {u.range(active)}
                      </T>
                      <T>
                        You {preciseTime(active.elapsed)}, ghost{" "}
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
                      <Action
                        kind="primary"
                        icon={Play}
                        label={"Replay selected stretch " + u.range(active)}
                        text="Replay stretch"
                        press={() => dismiss(() => replay(active))}
                        style={{ marginTop: 8 }}
                      />
                    </View>
                    <T display size={19}>
                      Select a split
                    </T>
                    <T color={c.sub} size={12}>
                      Change is gained (+) or lost (−) within each split.
                    </T>
                    <Row style={{ paddingVertical: 10, paddingHorizontal: 9 }}>
                      {["To " + u.unit, "You", "Ghost", "Change s"].map(
                        (v, j) => (
                          <T
                            key={v}
                            size={12}
                            color={c.sub}
                            style={{ flex: 1, textAlign: j ? "right" : "left" }}
                          >
                            {v}
                          </T>
                        ),
                      )}
                    </Row>
                  </>
                }
                renderItem={({ item: s }) => (
                  <Button
                    label={
                      u.range(s) +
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
                      borderRadius: 14,
                      backgroundColor:
                        s.from === active.from && s.to === active.to
                          ? c.terrain
                          : undefined,
                    }}
                  >
                    <Row>
                      {[
                        u.number(s.to, 3),
                        preciseTime(s.elapsed),
                        preciseTime(s.ghost),
                        Math.abs(s.gain) < 0.05
                          ? "Level"
                          : (s.gain > 0 ? "+" : "−") +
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
                    <T size={12} color={c.sub} style={{ textAlign: "right" }}>
                      Lead {leadLabel(s.after)}
                    </T>
                  </Button>
                )}
                ListFooterComponent={
                  <T size={12} color={c.sub} style={{ marginTop: 12 }}>
                    Finish: you {clock(run.duration)}, ghost{" "}
                    {clock(run.duration + analysis.values[200])},{" "}
                    {leadLabel(analysis.values[200])}
                  </T>
                }
              />
            </View>
          )}
        </Sheet>
      )}
    </>
  );
}
