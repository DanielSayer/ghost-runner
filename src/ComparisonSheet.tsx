import { useState } from "react";
import {
  Modal,
  View,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowRight, Check, Ghost, X } from "lucide-react-native";
import { Run, clock } from "./race";
import { mismatch, suggestions } from "./catalog";
import { Row, T, Button, useTheme } from "./theme";
import { useSession } from "./session";

import { date, runLabel } from "./runLabel";
function Summary({ run }: { run: Run }) {
  const c = useTheme();
  const title = date(run);
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Row style={{ flexWrap: "wrap", gap: 4 }}>
        <T size={16}>{title}</T>
        <T display size={26}>
          {clock(run.duration)}
        </T>
      </Row>
      {runLabel(run) !== title && (
        <T color={c.sub} size={13}>
          {run.name}
        </T>
      )}
      <T color={c.sub} size={13}>
        {(run.distance / 1000).toFixed(2)} km GPS
        {!run.watchTime && " · GPS time"}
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
  deleting,
  close,
  start,
  remove,
}: {
  runs: Run[];
  you: Run;
  deleting: boolean;
  close: () => void;
  start: (ghost: Run) => void;
  remove: () => void;
}) {
  const c = useTheme(),
    insets = useSafeAreaInsets();
  const { groups } = useSession();
  const courseName = groups.find((g) => g.runs.includes(you))?.name;
  const { height } = useWindowDimensions();
  const { fastest, previous } = suggestions(you, runs);
  const [ghost, choose] = useState(fastest);
  const [confirm, ask] = useState(deleting);
  const others = runs
    .filter((r) => r !== you)
    .sort((a, b) => b.start - a.start);
  const options = others
    .filter((r) => !mismatch(you, r))
    .sort((a, b) => Number(b === fastest) - Number(a === fastest));
  const cancel = () => (deleting || !confirm ? close() : ask(false));
  return (
    <Modal transparent animationType="slide" onRequestClose={cancel}>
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
          onPress={cancel}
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
            <T display size={32}>
              {confirm ? "Delete run?" : "Compare run"}
            </T>
            <Button label="Close" press={cancel}>
              <X size={21} color={c.sub} />
            </Button>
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
            {!confirm && (
              <T color={c.you} size={12} style={{ letterSpacing: 1 }}>
                YOU
              </T>
            )}
            <Row>
              <Summary run={you} />
            </Row>
            {confirm ? (
              <T color={c.sub} style={{ marginTop: 16, lineHeight: 21 }}>
                This removes the run from your library. The original file stays
                on your device.
              </T>
            ) : (
              <>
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
                  <Ghost size={20} color={c.ghost} />
                  <T display size={24}>
                    Choose a ghost
                  </T>
                </Row>
                {options.length === 0 && (
                  <T color={c.sub} style={{ lineHeight: 21 }}>
                    Import another run on this course to compare.
                    {others.length === 1 ? " " + mismatch(you, others[0]) : ""}
                  </T>
                )}
                {options.map((r, i) => {
                  const selected = ghost === r;
                  const tags = [
                    r === fastest && "Fastest",
                    r === previous && "Previous",
                  ]
                    .filter(Boolean)
                    .join(" \u00b7 ");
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
                            <T size={13} color={c.ghost}>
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
                            <Check
                              color={c.onAccent}
                              size={16}
                              strokeWidth={3}
                            />
                          )}
                        </View>
                      </Row>
                    </Pressable>
                  );
                })}
              </>
            )}
          </ScrollView>
          {confirm ? (
            <>
              <Button
                label="Delete run"
                press={remove}
                style={{
                  backgroundColor: c.destructive,
                  borderRadius: 16,
                  minHeight: 54,
                }}
              >
                <T color={c.onAccent}>Delete run</T>
              </Button>
              <Button label="Cancel" press={cancel}>
                <T>Cancel</T>
              </Button>
            </>
          ) : (
            <>
              {ghost && (
                <Button
                  label="Start replay"
                  press={() => start(ghost)}
                  style={{
                    backgroundColor: c.you,
                    borderRadius: 16,
                    minHeight: 54,
                  }}
                >
                  <Row style={{ gap: 8 }}>
                    <T color={c.onAccent} size={16}>
                      Start replay
                    </T>
                    <ArrowRight size={19} color={c.onAccent} />
                  </Row>
                </Button>
              )}
              <Button
                label="Delete this run"
                press={() => ask(true)}
                style={{ marginTop: 6 }}
              >
                <T color={c.sub} size={13}>
                  Delete this run
                </T>
              </Button>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
