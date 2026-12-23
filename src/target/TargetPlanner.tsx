import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import { ChevronDown, Lock, Pencil, Play } from "lucide-react-native";
import { clock, Run } from "../engine/race";
import { identity } from "../library/catalog";
import { plannedSections, statistics } from "../library/history";
import { count, date } from "../library/runLabel";
import { useSession } from "../library/session";
import { useCourseMeasurements } from "../library/useRecordedSections";
import { Action, Button, Card, Row, Segmented, T, useTheme } from "../ui/theme";
import {
  allocate,
  checkpoints,
  defaultPlan,
  evidence,
  lengths,
  pattern,
  Plan,
  Strategy,
  targetGhost,
} from "./plan";
import { TimeEditor, splitName } from "./TimeEditor";

export function TargetPlanner({ id, runs }: { id: string; runs: Run[] }) {
  const { targets, start } = useSession();
  const c = useTheme();
  const saved = targets.plans[id];
  const plan = useMemo(() => saved ?? defaultPlan(runs), [saved, runs]);
  const { distance, goal, strategy } = plan;
  const measure = useCallback(
    (reference: Run, r: Run) => plannedSections(reference, r, distance),
    [distance],
  );
  const rows = useCourseMeasurements(runs, measure);
  const stats = useMemo(() => statistics(runs), [runs]);
  const history = useMemo(
    () => (rows ? evidence(distance, rows) : undefined),
    [rows, distance],
  );
  const [editing, edit] = useState<number>();
  const [selected, select] = useState<Run>();
  const [choosing, choose] = useState(false);
  const [notice, say] = useState("");
  const [undo, remember] = useState<Plan>();
  const attempt = selected && runs.includes(selected) ? selected : stats.latest;
  if (targets.status === "loading") return <T>Loading target…</T>;
  if (targets.status === "unavailable")
    return (
      <T color={c.warning}>
        Couldn’t read saved plans. Reopen the app to try again.
      </T>
    );
  const parts = lengths(distance);
  const seconds = allocate(plan)!;
  const fixed = pattern(plan).fixed;
  const last = seconds.length - 1;
  const final = history?.sections[last];
  const beat =
    final?.times.filter((t) => Math.round(t) <= seconds[last]).length ?? 0;
  const stretch = final?.best !== undefined && final.best > seconds[last];
  const extreme = seconds.findIndex((s, i) => s < parts[i] * 0.12);
  function save(p: Plan) {
    if (!allocate(p)) {
      say(
        "The fixed splits don’t fit this goal. Increase your finish time first.",
      );
      return;
    }
    remember(plan);
    targets.save(id, p);
    edit(undefined);
    say("");
  }
  function change(s: Strategy) {
    if (s === "course" && !history?.weights) {
      say(
        history
          ? "No complete GPS attempts yet. Try even pace."
          : "Checking GPS coverage…",
      );
      return;
    }
    if (s === "negative" && parts.length === 1) {
      say("Negative splits need more than one section.");
      return;
    }
    const next = { ...plan, strategy: s };
    if (s === "course") next.course = history?.weights;
    if (s === "custom" && !next.custom) next.custom = pattern(plan);
    save(next);
  }
  const explanation = {
    even: "Hold the same pace. Tap a split to customise.",
    negative: "Start easier and get faster each kilometre.",
    course: "Based on your typical pacing across complete runs.",
    custom: "Tap a split to fix it. Auto splits share the remaining time.",
  };
  const times = checkpoints(seconds);
  return (
    <>
      <Card style={{ gap: 10 }}>
        <Row style={{ gap: 12 }}>
          <Button
            label="Edit target finish"
            press={() => edit(-1)}
            style={{ alignItems: "flex-start", flex: 1 }}
          >
            <T color={c.sub} size={13}>
              Target finish
            </T>
            <Row style={{ gap: 8 }}>
              <T display size={32} color={c.you}>
                {clock(goal)}
              </T>
              <Pencil size={16} color={c.you} />
            </Row>
          </Button>
          <View style={{ alignItems: "flex-end" }}>
            <T color={c.sub} size={13}>
              {distance / 1000} km plan
            </T>
            <T display size={23}>
              {clock((goal * 1000) / distance)}/km
            </T>
          </View>
        </Row>
        <Row>
          <T size={13} color={c.sub}>
            PB {clock(stats.best)} · {count(runs.length, "attempt")}
          </T>
          <T color={c.sub} size={13}>
            {!saved
              ? "Starts at PB"
              : targets.status === "saved"
                ? "Saved on device"
                : targets.status === "saving"
                  ? "Saving…"
                  : "Unsaved"}
          </T>
        </Row>
        {targets.status === "failed" && (
          <Action
            label="Retry saving plan"
            press={() => targets.save(id, plan)}
          />
        )}
      </Card>
      <View style={{ gap: 8 }}>
        <Segmented
          role="radio"
          value={strategy}
          change={change}
          options={[
            { value: "even", text: "Even" },
            { value: "course", text: "Course" },
            { value: "negative", text: "Negative split" },
            { value: "custom", text: "Custom" },
          ]}
        />
        <T color={notice ? c.warning : c.sub} size={13}>
          {notice || explanation[strategy]}
        </T>
      </View>
      <Card style={{ paddingVertical: 10, gap: 4 }}>
        <Row style={{ minHeight: 26 }}>
          {["Split", "Pace /km", "At", "Best split"].map((title, i) => (
            <T
              key={title}
              size={12}
              color={c.sub}
              style={{ flex: 1, textAlign: i ? "right" : "left" }}
            >
              {title}
            </T>
          ))}
        </Row>
        {seconds.map((s, i) => {
          const elapsed = times[i];
          const section = history?.sections[i];
          const best = section?.best;
          const pinned = fixed[i] !== null;
          const partial = parts[i] !== 1000;
          return (
            <Button
              key={i}
              label={`Edit ${splitName(i, parts[i])}, ${clock(s)}, ${pinned ? "fixed" : "auto"}, checkpoint ${clock(elapsed)}, best ${best === undefined ? "unknown" : clock(best)}`}
              press={() => edit(i)}
              style={{
                borderTopWidth: 1,
                borderColor: c.line,
                flexDirection: "row",
                minHeight: 49,
              }}
            >
              <View style={{ flex: 1 }}>
                <Row style={{ justifyContent: "flex-start", gap: 4 }}>
                  <T weight="semi">
                    {partial ? parts[i] + " m" : i + 1 + " km"}
                  </T>
                  {pinned ? (
                    <Lock size={12} color={c.you} />
                  ) : (
                    <Pencil size={11} color={c.sub} />
                  )}
                </Row>
                {(strategy === "custom" || partial) && (
                  <T size={11} color={pinned ? c.you : c.sub}>
                    {pinned ? "Fixed" : "Auto"}
                  </T>
                )}
              </View>
              <View style={{ flex: 1, alignItems: "flex-end" }}>
                <T display size={18} color={c.you}>
                  {clock((s * 1000) / parts[i])}
                </T>
                {partial && <T size={12}>{clock(s)} split</T>}
              </View>
              <T display fit size={18} style={{ flex: 1, textAlign: "right" }}>
                {clock(elapsed)}
              </T>
              <T
                display
                size={15}
                color={best !== undefined && best > s ? c.warning : c.sub}
                style={{ flex: 1, textAlign: "right" }}
              >
                {best === undefined ? "—" : clock(best)}
              </T>
            </Button>
          );
        })}
        <View style={{ gap: 4, paddingVertical: 7 }}>
          {extreme >= 0 && (
            <T color={c.warning} weight="bold">
              {splitName(extreme, parts[extreme])} requires a pace faster than
              2:00/km. Check your splits.
            </T>
          )}
          <T color={stretch ? c.warning : c.ink} weight="semi">
            {!history
              ? "Checking past splits…"
              : final?.best === undefined
                ? "No reliable finish split yet."
                : stretch
                  ? `Last ${parts[last] === 1000 ? "km" : parts[last] + " m"} needs ${clock(seconds[last])} · ${final.best - seconds[last]}s faster than your best.`
                  : `You ran the last ${parts[last] === 1000 ? "km" : parts[last] + " m"} in ${clock(seconds[last])} or faster in ${beat} of ${final.times.length} attempts.`}
          </T>
          {history && (
            <T size={12} color={c.sub}>
              {history.count < 3 ? "Limited history. " : ""}
              {count(history.count, "complete run")} · GPS scaled to{" "}
              {distance / 1000} km. Best splits can come from different runs.
            </T>
          )}
        </View>
        {undo && (
          <Row style={{ justifyContent: "flex-end", gap: 6 }}>
            {strategy === "custom" && fixed.some((v) => v !== null) && (
              <Action
                label="Release all"
                kind="plain"
                press={() => save({ ...plan, custom: undefined })}
              />
            )}
            <Action
              label="Undo"
              kind="plain"
              press={() => {
                targets.save(id, undo);
                remember(undefined);
                say("");
              }}
            />
          </Row>
        )}
      </Card>
      <View style={{ gap: 8 }}>
        <T display size={18}>
          Replay against target
        </T>
        <Button
          label="Choose saved attempt"
          press={() => choose(!choosing)}
          style={{
            flexDirection: "row",
            gap: 8,
            backgroundColor: c.panel,
            borderRadius: 16,
            paddingHorizontal: 14,
            minHeight: 50,
          }}
        >
          <T style={{ flex: 1 }}>
            {attempt === stats.latest ? "Latest · " : ""}
            {date(attempt)}
          </T>
          <T display size={17}>
            {clock(attempt.duration)}
          </T>
          <ChevronDown color={c.sub} size={18} />
        </Button>
        {choosing &&
          runs.map((r) => (
            <Action
              key={identity(r)}
              label={date(r) + " · " + clock(r.duration) + " · " + r.name}
              press={() => {
                select(r);
                choose(false);
              }}
            />
          ))}
        <Action
          label={"Replay vs " + clock(goal) + " target"}
          kind="primary"
          icon={Play}
          press={() => {
            if (!saved) save(plan);
            start(attempt, targetGhost(attempt, { distance, seconds }));
          }}
        />
      </View>
      {editing !== undefined && (
        <TimeEditor
          plan={plan}
          index={editing}
          close={() => edit(undefined)}
          apply={save}
        />
      )}
    </>
  );
}
