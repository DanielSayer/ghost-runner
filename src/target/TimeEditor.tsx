import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { Delete, X } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { clock } from "../engine/race";
import {
  Action,
  Button,
  Card,
  IconButton,
  Row,
  T,
  useTheme,
} from "../ui/theme";
import { allocate, lengths, pattern, pin, Plan } from "./plan";

export function splitName(i: number, metres: number) {
  return metres === 1000 ? "Km " + (i + 1) : "Last " + metres + " m";
}

export function TimeEditor({
  plan,
  index,
  best,
  apply,
  close,
}: {
  plan: Plan;
  index: number;
  best?: (number | undefined)[];
  apply: (next: Plan, advance?: boolean) => void;
  close: () => void;
}) {
  const c = useTheme();
  const goal = index < 0;
  const before = allocate(plan)!;
  const initial = goal ? plan.goal : before[index];
  const metres = lengths(plan.distance);
  const [input, set] = useState<string>();
  const [adjusted, mark] = useState(false);
  const raw = input ?? clock(initial).replace(":", "");
  const digits = raw.padStart(3, "0");
  const seconds = Number(digits.slice(-2));
  const value = Number(digits.slice(0, -2)) * 60 + seconds;
  const next = goal ? { ...plan, goal: value } : pin(plan, index, value);
  const after = seconds < 60 && value > 0 ? allocate(next) : undefined;
  const fixed = pattern(next).fixed;
  const free = fixed.flatMap((s, i) => (s === null ? [i] : []));
  const combined = fixed.reduce<number>((a, v) => a + (v ?? 0), 0);
  const useSum =
    !goal &&
    seconds < 60 &&
    value > 0 &&
    !free.length &&
    combined !== plan.goal;
  const pinned = !goal && pattern(plan).fixed[index] !== null;
  const reset = goal
    ? { ...plan, goal: value, strategy: "even" as const, custom: undefined }
    : pin(plan, index, null);
  const last = before.length - 1;
  const released =
    goal && !free.length && value > 0 && seconds < 60 && !after
      ? pin(next, last, null)
      : undefined;
  const releaseTime = released && allocate(released)?.[last];
  const changed = free.filter((i) => after && after[i] !== before[i]);
  const extreme = after?.findIndex((s, i) => s < metres[i] * 0.12) ?? -1;
  const invalid =
    seconds >= 60
      ? "Seconds must be under 60."
      : !value
        ? "Enter minutes and seconds."
        : !free.length
          ? useSum
            ? `These splits add up to ${clock(combined)}, outside the ${clock(plan.goal)} goal.`
            : "All splits are fixed. Choose which times to keep."
          : "Too little time left. Shorten a fixed split or increase the goal.";
  const replace =
    !goal &&
    plan.strategy !== "custom" &&
    plan.custom?.fixed.some((s) => s !== null);
  function adjust(delta: number) {
    mark(true);
    set(clock(Math.max(1, Math.min(value + delta, 599999))).replace(":", ""));
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0009" }}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: 14,
          }}
        >
          <Card
            style={{
              gap: 10,
              width: "100%",
              maxWidth: 440,
              alignSelf: "center",
            }}
          >
            <Row>
              <T display size={19}>
                {goal
                  ? "Target finish"
                  : splitName(index, metres[index]) + " split time"}
              </T>
              <IconButton
                icon={X}
                label="Cancel time edit"
                press={close}
                bare
              />
            </Row>
            <Row>
              <Action
                label="Subtract five seconds"
                text="−5s"
                press={() => adjust(-5)}
              />
              <View style={{ alignItems: "center" }}>
                <T display size={38} color={c.you}>
                  {Number(digits.slice(0, -2))}:{digits.slice(-2)}
                </T>
                <T size={12} color={c.sub}>
                  min : sec
                </T>
              </View>
              <Action
                label="Add five seconds"
                text="+5s"
                press={() => adjust(5)}
              />
            </Row>
            <View style={{ gap: 4, minHeight: 112, justifyContent: "center" }}>
              {!after ? (
                <T color={c.warning}>{invalid}</T>
              ) : (
                <>
                  <T weight="semi">
                    {goal
                      ? clock(value) + " finish"
                      : "Fix this split at " +
                        clock(value) +
                        " · " +
                        clock(plan.goal) +
                        " finish"}
                  </T>
                  {!goal && best?.[index] !== undefined && (
                    <T
                      color={best[index] > value ? c.warning : c.sub}
                      size={13}
                    >
                      Your best here is {clock(best[index])}
                      {value < best[index]
                        ? " · " + (best[index] - value) + "s faster needed"
                        : ""}
                    </T>
                  )}
                  {changed.slice(0, 5).map((i) => {
                    const prior = best?.[i];
                    const delta = prior === undefined ? 0 : prior - after[i];
                    return (
                      <Row key={i}>
                        <T size={13}>{splitName(i, metres[i])}</T>
                        <T size={13} color={delta > 0 ? c.warning : c.sub}>
                          {clock(before[i])} → {clock(after[i])}
                          {delta > 0 ? " · " + delta + "s under best" : ""}
                        </T>
                      </Row>
                    );
                  })}
                  {changed.length > 5 && (
                    <T size={13}>+{changed.length - 5} more auto splits</T>
                  )}
                  {!changed.length && (
                    <T size={13} color={c.sub}>
                      Other splits stay the same.
                    </T>
                  )}
                  {extreme >= 0 && (
                    <T color={c.warning}>
                      {splitName(extreme, metres[extreme])} would be faster than
                      2:00/km. Check the time.
                    </T>
                  )}
                  {replace && (
                    <T color={c.warning}>
                      This replaces your previous custom splits.
                    </T>
                  )}
                </>
              )}
            </View>
            {[
              ["1", "2", "3"],
              ["4", "5", "6"],
              ["7", "8", "9"],
              ["Clear", "0", "Delete"],
            ].map((row) => (
              <Row key={row[0]} style={{ gap: 8 }}>
                {row.map((k) => (
                  <Button
                    key={k}
                    label={k}
                    press={() => {
                      mark(false);
                      set(
                        k === "Delete"
                          ? raw.slice(0, -1)
                          : k === "Clear"
                            ? ""
                            : ((adjusted ? "" : (input ?? "")) + k).slice(0, 6),
                      );
                    }}
                    style={{
                      flex: 1,
                      backgroundColor: c.line,
                      borderRadius: 14,
                      minHeight: 48,
                    }}
                  >
                    {k === "Delete" ? (
                      <Delete color={c.ink} size={20} />
                    ) : (
                      <T weight="semi" size={k === "Clear" ? 15 : 21}>
                        {k}
                      </T>
                    )}
                  </Button>
                ))}
              </Row>
            ))}
            <Action
              kind="primary"
              disabled={!after}
              label={
                goal
                  ? "Set target"
                  : replace
                    ? "Replace custom plan"
                    : "Fix split"
              }
              press={() => apply(next)}
            />
            {useSum && (
              <Action
                label={"Use " + clock(combined) + " finish"}
                press={() => apply({ ...next, goal: combined })}
              />
            )}
            {!goal && !replace && after && index < before.length - 1 && (
              <Action label="Fix & next" press={() => apply(next, true)} />
            )}
            {pinned && (
              <Action
                label="Release split to auto"
                kind="plain"
                press={() => apply(reset)}
              />
            )}
            {released && releaseTime !== undefined && (
              <Action
                label={
                  "Keep earlier splits · " +
                  splitName(last, metres[last]) +
                  " " +
                  clock(releaseTime)
                }
                press={() => apply(released)}
              />
            )}
            {goal && !after && value > 0 && seconds < 60 && allocate(reset) && (
              <Action
                label="Clear fixed splits and use even pace"
                kind="plain"
                press={() => apply(reset)}
              />
            )}
          </Card>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
