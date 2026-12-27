import { useUnits } from "../ui/Appearance";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { clock } from "../engine/clock";
import { duration } from "../engine/analysis";
import { count } from "../library/runLabel";
import { Disclosure, Reveal } from "../ui/motion";
import { Row, T, useTheme } from "../ui/theme";
import { evidence, fastPace, fasterThanLimit, Plan } from "./plan";
import { splitName } from "./TimeEditor";

export function Assessment({
  history,
  seconds,
  plan,
}: {
  history?: ReturnType<typeof evidence>;
  seconds: number[];
  plan: Plan;
}) {
  const u = useUnits();
  const c = useTheme();
  const [open, setOpen] = useState(false);
  if (!history) return <T>Checking past splits…</T>;
  const { sections } = history;
  const last = sections.length - 1;
  const finish = sections[last];
  const label =
    finish.metres === 1000 ? "Last km" : "Last " + finish.metres + " m";
  const beat = finish.times.filter(
    (t) => Math.round(t) <= seconds[last],
  ).length;
  const extra = sections.map((s, i) => (s.best ?? seconds[i]) - seconds[i]);
  const hardest = extra.indexOf(Math.max(...extra));
  const faster = extra.filter((v) => v > 0).length;
  const extreme = seconds.findIndex((s, i) =>
    fasterThanLimit(s, sections[i].metres),
  );
  const focus = extra[last] > 0 ? last : hardest;
  const where =
    focus === last ? label : splitName(focus, sections[focus].metres);
  const summary =
    extreme >= 0
      ? `Check ${splitName(extreme, sections[extreme].metres)} · faster than ${clock(u.pace(fastPace))}${u.per}`
      : faster
        ? `${where} · ${duration(extra[focus])} faster than your best`
        : finish.best === undefined
          ? "No reliable finish split yet"
          : `${label} on pace in ${beat} of ${count(finish.times.length, "run")}`;
  return (
    <View style={{ borderTopWidth: 1, borderColor: c.line }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint="Compare the plan with your past runs"
        onPress={() => setOpen(!open)}
      >
        <Row style={{ minHeight: 48, gap: 8 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <T weight="semi" color={extreme >= 0 ? c.warning : c.ink}>
              {summary}
            </T>
            {history.count < 3 && (
              <T size={12} color={c.sub}>
                Limited history · {count(history.count, "complete run")}
              </T>
            )}
          </View>
          <Disclosure open={open} size={18} color={c.sub} />
        </Row>
      </Pressable>
      {open && (
        <Reveal style={{ gap: 6, paddingBottom: 10 }}>
          {faster > 0 && (
            <T>
              {faster} of {count(sections.length, "split")} would set{" "}
              {faster === 1 ? "a new best" : "new bests"}.
            </T>
          )}
          {extra[hardest] > 0 && hardest !== focus && (
            <T>
              {splitName(hardest, sections[hardest].metres)} needs the biggest
              gain · {duration(extra[hardest])}
            </T>
          )}
          {finish.best !== undefined ? (
            <T>
              Best {label.toLowerCase()} · {clock(finish.best)}
              {finish.bestStart ? " after " + clock(finish.bestStart) : ""}
            </T>
          ) : (
            faster > 0 && <T>No reliable finish split yet.</T>
          )}
          <T size={13} color={c.sub}>
            {history.count >= 3
              ? count(history.count, "complete run") + " · "
              : ""}
            GPS scaled to {u.distance(plan.distance, 3)}. Best splits can come
            from different runs.
          </T>
        </Reveal>
      )}
    </View>
  );
}
