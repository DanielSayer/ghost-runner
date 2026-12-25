import { useUnits, useAppearance } from "../ui/Appearance";

import { useMemo, useState } from "react";
import {
  Modal,
  View,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, Play, X } from "lucide-react-native";
import type { Run } from "../engine/recording";
import { clock } from "../engine/clock";
import { mismatch, suggestions } from "./catalog";
import { Action, IconButton, Row, T, useTheme } from "../ui/theme";
import { Mark } from "../brand/Logo";
import { useLibrary } from "./session";

import { useRecordedSections } from "./useRecordedSections";
import { theoreticalBest } from "./theoretical";
import { date, runLabel } from "./runLabel";
function Summary({ run }: { run: Run }) {
  const u = useUnits();
  const c = useTheme();
  const title = date(run);
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Row style={{ flexWrap: "wrap", gap: 4, alignItems: "baseline" }}>
        <T weight="semi" size={16}>
          {title}
        </T>
        <T display size={19}>
          {clock(run.duration)}
        </T>
      </Row>
      {runLabel(run) !== title && (
        <T color={c.sub} size={13}>
          {run.name}
        </T>
      )}
      <T color={c.sub} size={13}>
        {u.distance(run.distance)} GPS
        {!run.watchTime && ", GPS time"}
      </T>
      {run.warning && (
        <T color={c.warning} size={13}>
          {run.warning}
        </T>
      )}
    </View>
  );
}
export function ComparisonSheet({
  runs,
  you,
  close,
  start,
}: {
  runs: Run[];
  you: Run;
  close: () => void;
  start: (ghost: Run) => void;
}) {
  const c = useTheme(),
    insets = useSafeAreaInsets();
  const { groups } = useLibrary();
  const group = groups.find((g) => g.runs.includes(you));
  const courseName = group?.name;
  const { value: rows, failure } = useRecordedSections(group?.runs);
  const composite = useMemo(
    () => (rows && group ? theoreticalBest(group.runs).ghost : undefined),
    [group, rows],
  );
  const { height } = useWindowDimensions();
  const { fastest, previous } = suggestions(you, runs);
  const { prefs } = useAppearance();
  const [ghost, choose] = useState(
    prefs.ghost === "Previous" ? (previous ?? fastest) : fastest,
  );

  const others = runs
    .filter((r) => r !== you)
    .sort((a, b) => b.start - a.start);
  const options = others
    .filter((r) => !mismatch(you, r))
    .sort((a, b) => Number(b === fastest) - Number(a === fastest));
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View
        style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          style={{
            ...StyleSheet.absoluteFill,
            backgroundColor: c.bg,
            opacity: 0.72,
          }}
          onPress={close}
        />
        <View
          style={{
            width: "100%",
            maxWidth: 540,
            maxHeight: height - insets.top - 20,
            paddingHorizontal: 20,
            paddingTop: 14,
            paddingBottom: insets.bottom + 12,
            backgroundColor: c.panel,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
          }}
        >
          <Row style={{ marginBottom: 12 }}>
            <T display size={24} style={{ flexShrink: 1 }}>
              Compare run
            </T>
            <IconButton bare label="Close" icon={X} press={close} />
          </Row>
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ paddingBottom: 12 }}
          >
            {!!courseName && (
              <T color={c.sub} style={{ marginBottom: 12 }}>
                {courseName}
              </T>
            )}

            <T
              weight="semi"
              color={c.you}
              size={13}
              style={{ marginBottom: 2 }}
            >
              You
            </T>
            <Row>
              <Summary run={you} />
            </Row>
            <Row
              style={{
                marginTop: 18,
                paddingTop: 16,
                borderTopWidth: 1,
                borderColor: c.line,
                justifyContent: "flex-start",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <Mark size={24} color={c.ghost} eyes={c.panel} />
              <T display size={19}>
                Choose a ghost
              </T>
            </Row>
            {options.length === 0 && (
              <T color={c.sub} style={{ lineHeight: 21 }}>
                Import another run on this course to compare.
                {others.length === 1 ? " " + mismatch(you, others[0]) : ""}
              </T>
            )}
            {!rows && group && (
              <T color={c.sub} size={12}>
                {failure
                  ? "Couldn’t calculate theoretical best."
                  : "Calculating theoretical best…"}
              </T>
            )}
            {composite && (
              <Pressable
                role="radio"
                aria-checked={ghost === composite}
                accessibilityState={{ checked: ghost === composite }}
                accessibilityLabel={
                  "Theoretical best, " +
                  clock(composite.duration) +
                  ", not a recorded run"
                }
                onPress={() => choose(composite)}
                style={{
                  padding: 14,
                  marginBottom: 8,
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderColor: ghost === composite ? c.ghost : c.line,
                  backgroundColor: c.bg,
                  gap: 6,
                }}
              >
                <Row style={{ flexWrap: "wrap", gap: 8 }}>
                  <T weight="semi" color={c.ghost}>
                    Theoretical best
                  </T>
                  <T display size={19}>
                    {clock(composite.duration)}
                  </T>
                </Row>
                <T size={12} color={c.sub}>
                  Fastest sections combined. Not a recorded run or prediction
                </T>
              </Pressable>
            )}
            {options.map((r, i) => {
              const selected = ghost === r;
              const tags = [
                r === fastest && "Fastest",
                r === previous && "Previous",
              ]
                .filter(Boolean)
                .join(", ");
              return (
                <Pressable
                  key={i}
                  role="radio"
                  aria-checked={selected}
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={[
                    date(r),
                    runLabel(r) !== date(r) && r.name,
                    clock(r.duration),
                    tags,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  onPress={() => choose(r)}
                  style={{
                    borderRadius: 16,
                    padding: 14,
                    marginBottom: 8,
                    borderWidth: 1.5,
                    borderColor: selected ? c.ghost : c.line,
                    backgroundColor: c.bg,
                  }}
                >
                  <Row style={{ gap: 14 }}>
                    <View style={{ flex: 1, gap: 6 }}>
                      <Row>
                        <Summary run={r} />
                      </Row>
                      {!!tags && (
                        <T weight="semi" size={13} color={c.ghost}>
                          {tags}
                        </T>
                      )}
                    </View>
                    <View
                      style={{
                        borderRadius: 12,
                        width: 24,
                        height: 24,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: 1.5,
                        borderColor: selected ? c.ghost : c.sub,
                        backgroundColor: selected ? c.ghost : "transparent",
                      }}
                    >
                      {selected && (
                        <Check color={c.onAccent} size={16} strokeWidth={3} />
                      )}
                    </View>
                  </Row>
                </Pressable>
              );
            })}
          </ScrollView>
          {ghost && (
            <Action
              kind="primary"
              label="Start replay"
              icon={Play}
              press={() => start(ghost)}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}
