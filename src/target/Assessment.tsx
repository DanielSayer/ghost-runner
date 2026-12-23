import { View } from "react-native";
import { clock } from "../engine/race";
import { duration } from "../engine/analysis";
import { count } from "../library/runLabel";
import { T, useTheme } from "../ui/theme";
import { evidence, Plan } from "./plan";
import { splitName } from "./TimeEditor";

export function Assessment({
  history,
  seconds,
  plan,
  best,
}: {
  history?: ReturnType<typeof evidence>;
  seconds: number[];
  plan: Plan;
  best: number;
}) {
  const c = useTheme();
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
  const extreme = seconds.findIndex((s, i) => s < sections[i].metres * 0.12);
  return (
    <View style={{ gap: 5, paddingVertical: 7 }}>
      {extreme >= 0 && (
        <T color={c.warning} weight="bold">
          {splitName(extreme, sections[extreme].metres)} requires a pace faster
          than 2:00/km. Check your splits.
        </T>
      )}
      {(best > plan.goal || faster > 0) && (
        <T weight="semi" color={c.warning}>
          {best > plan.goal
            ? duration(best - plan.goal) + " faster than PB. "
            : ""}
          {faster > 0
            ? count(faster, "split") +
              (faster === 1 ? " needs" : " need") +
              " a new best."
            : ""}
          {faster > 0 && hardest !== last
            ? " " +
              splitName(hardest, sections[hardest].metres) +
              " is " +
              duration(extra[hardest]) +
              " under your best."
            : ""}
        </T>
      )}
      <T color={extra[last] > 0 ? c.warning : c.ink} weight="semi">
        {finish.best === undefined
          ? "No reliable finish split yet."
          : extra[last] > 0
            ? `${label} needs ${clock(seconds[last])} (${duration(extra[last])} faster). Your best was ${clock(finish.best)}${finish.bestStart ? " after " + clock(finish.bestStart) : ""}.`
            : `You’ve run the ${label.toLowerCase()} in ${clock(seconds[last])} or faster ${beat} of ${finish.times.length} times.`}
      </T>
      <T size={12} color={c.sub}>
        {history.count < 3 ? "Limited history. " : ""}
        {count(history.count, "complete run")} · GPS scaled to{" "}
        {plan.distance / 1000} km. Best splits can come from different runs.
      </T>
    </View>
  );
}
