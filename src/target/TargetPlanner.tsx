import { useUnits } from "../ui/Appearance";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import { ChevronDown, Lock, Pencil, Play } from "lucide-react-native";
import { duration } from "../engine/analysis";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";
import { identity } from "../engine/recording";
import { plannedSections } from "../library/splitTiming";
import { statistics } from "../library/history";
import { count, date } from "../library/runLabel";
import { useSessionNavigation, useSessionTargets } from "../library/session";
import { useCourseMeasurements } from "../library/useRecordedSections";
import { Action, Button, Card, Row, Segmented, T, useTheme } from "../ui/theme";
import {
  allocate,
  checkpoints,
  defaultPlan,
  distances,
  evidence,
  lengths,
  pattern,
  Plan,
  Strategy,
  supportedDistance,
  targetGhost,
} from "./plan";
import { Assessment } from "./Assessment";
import { TimeEditor, splitName } from "./TimeEditor";

export function TargetPlanner({ id, runs }: { id: string; runs: Run[] }) {
  const { start } = useSessionNavigation();
  const targets = useSessionTargets();
  const u = useUnits();
  const c = useTheme();
  const saved = targets.plans[id];
  const stats = useMemo(() => statistics(runs), [runs]);
  const { gps, suggested } = useMemo(() => distances(runs), [runs]);
  const plan = useMemo(
    () => saved ?? defaultPlan(runs, suggested, stats.best),
    [saved, runs, suggested, stats.best],
  );
  const distance = plan?.distance ?? suggested;
  const measure = useCallback(
    (reference: Run, r: Run) => plannedSections(reference, r, distance),
    [distance],
  );
  const { value: rows, failure } = useCourseMeasurements(
    plan ? runs : undefined,
    measure,
  );
  const history = useMemo(
    () => (rows ? evidence(distance, rows) : undefined),
    [rows, distance],
  );
  const [editing, edit] = useState<number>();
  const [selected, select] = useState<Run>();
  const [choosing, choose] = useState(false);
  const [notice, say] = useState("");
  const [distanceOpen, toggleDistance] = useState(false);
  const undo = targets.past[id]?.length > 0;
  const attempt = selected && runs.includes(selected) ? selected : stats.latest;
  if (targets.status === "loading") return <T>Loading target…</T>;
  if (targets.status === "unavailable")
    return (
      <Action label="Couldn’t read plans. Tap to retry" press={targets.retry} />
    );
  if (!plan) return <T>Targets require a distance from 50 m to 1,000 km.</T>;
  const { goal, strategy } = plan;
  const choices = [...new Set([gps, suggested, distance])].filter(
    supportedDistance,
  );
  const parts = lengths(distance);
  const seconds = allocate(plan)!;
  const fixed = pattern(plan).fixed;
  const canRelease = fixed.some((v) => v !== null);
  const stale =
    strategy === "course" &&
    history &&
    (history.count !== plan.courseCount ||
      JSON.stringify(history.weights) !== JSON.stringify(plan.course));
  function save(p: Plan, advance = false) {
    if (!allocate(p)) {
      say("Unlock a split or increase the finish time.");
      return;
    }
    targets.save(
      id,
      p.strategy === "custom" ? { ...p, customGoal: p.goal } : p,
      plan,
    );
    edit(advance && editing !== undefined ? editing + 1 : undefined);
    toggleDistance(false);
    say("");
  }
  function change(s: Strategy) {
    if (s === strategy && !stale) {
      say("");
      return;
    }
    if (s === "course" && !history?.weights) {
      say(
        history
          ? "No complete GPS attempts yet. Try even pace."
          : failure
            ? "Couldn’t check GPS coverage."
            : "Checking GPS coverage…",
      );
      return;
    }
    if (s === "negative" && parts.length === 1) {
      say("Negative splits need more than one section.");
      return;
    }
    const next = { ...plan, strategy: s };
    if (s === "course") {
      next.course = history?.weights;
      next.courseCount = history?.count;
    }
    if (s === "custom" && !next.custom?.fixed.some((v) => v !== null))
      next.custom = pattern(plan);
    save(next);
  }
  const previousCustom: Plan = {
    ...plan,
    goal: plan.customGoal ?? goal,
    strategy: "custom",
  };
  const restoreCustom =
    strategy !== "custom" &&
    plan.customGoal &&
    plan.custom &&
    !allocate({ ...plan, strategy: "custom" }) &&
    allocate(previousCustom);
  const free = fixed.filter((v) => v === null).length;
  const autoIndex = fixed.indexOf(null);
  const explanation = {
    even: "Tap a split to customise.",
    negative: "Start easy, finish faster.",
    course:
      "Matches your pacing from " +
      ((plan.courseCount ?? 0) < 3 ? "only " : "") +
      count(plan.courseCount ?? 0, "complete run") +
      ".",
    custom: !canRelease
      ? "Tap a split to lock its time."
      : free === 0
        ? "All splits locked"
        : free === 1
          ? splitName(autoIndex, parts[autoIndex]) + " adjusts automatically."
          : free + " splits adjust automatically.",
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
          <Button
            label="Plan distance"
            press={() => toggleDistance(!distanceOpen)}
            style={{ alignItems: "flex-end" }}
          >
            <T color={c.sub} size={13}>
              {u.distance(distance, 3)} plan ▾
            </T>
            <T display size={23}>
              {clock((goal * u.paceScale) / distance)}
              {u.per}
            </T>
          </Button>
        </Row>
        {distanceOpen && (
          <View style={{ gap: 6 }}>
            <T size={13} color={c.sub}>
              Median GPS distance {u.distance(gps, 3)}. Splits use the same
              fraction of each run.
            </T>
            {choices.length > 1 && (
              <>
                <T size={13}>Changing distance resets splits to even pace.</T>
                <Row style={{ gap: 6 }}>
                  {choices.map((m) => (
                    <Action
                      key={m}
                      label={u.distance(m, 3)}
                      style={{ flex: 1 }}
                      disabled={m === distance}
                      press={() =>
                        save({ goal, distance: m, strategy: "even" })
                      }
                    />
                  ))}
                </Row>
              </>
            )}
          </View>
        )}
        {targets.invalid.includes(id) && (
          <T color={c.warning}>
            This saved target was unreadable. Set a finish to replace it.
          </T>
        )}
        <Row>
          <T size={13} color={c.sub}>
            PB {clock(stats.best)} ·{" "}
            {goal < stats.best
              ? duration(stats.best - goal) + " to gain"
              : count(runs.length, "attempt")}
          </T>
          <T color={c.sub} size={13}>
            {!saved
              ? goal === stats.best
                ? "Starts at PB"
                : "Suggested"
              : targets.status === "saved"
                ? "Saved"
                : targets.status === "saving"
                  ? "Saving…"
                  : "Unsaved"}
          </T>
        </Row>
        {targets.status === "failed" && (
          <Action label="Retry saving plan" press={targets.retry} />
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
          {notice ||
            (parts.length === 1
              ? "Tap to change the finish."
              : explanation[strategy])}
        </T>
        {!!restoreCustom && (
          <Action
            label={"Restore " + clock(previousCustom.goal) + " custom plan"}
            press={() => save(previousCustom)}
          />
        )}
        {stale && (
          <T color={c.sub} size={13}>
            {history.weights
              ? "History changed. Tap Course to update."
              : "Saved pacing · no complete attempts left."}
          </T>
        )}
      </View>
      <Card style={{ paddingVertical: 10, gap: 4 }}>
        <Row style={{ minHeight: 26 }}>
          {["Split", "Pace " + u.per, "Elapsed", "Best split"].map(
            (title, i) => (
              <T
                key={title}
                size={12}
                color={c.sub}
                style={{ flex: 1, textAlign: i ? "right" : "left" }}
              >
                {title}
              </T>
            ),
          )}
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
              label={`Edit ${splitName(i, parts[i])}, ${clock(s)}, ${pinned ? "locked" : "auto"}, checkpoint ${clock(elapsed)}, best ${best === undefined ? "unknown" : clock(best)}`}
              press={() => edit(seconds.length === 1 ? -1 : i)}
              style={{
                borderTopWidth: 1,
                borderColor: c.line,
                flexDirection: "row",
                minHeight: 46,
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
              </View>
              <View style={{ flex: 1, alignItems: "flex-end" }}>
                <T display size={18} color={c.you}>
                  {clock((s * u.paceScale) / parts[i])}
                </T>
                {partial && <T size={12}>{clock(s)} split</T>}
              </View>
              <T display fit size={18} style={{ flex: 1, textAlign: "right" }}>
                {clock(elapsed)}
              </T>
              <T
                display
                size={15}
                color={c.sub}
                style={{ flex: 1, textAlign: "right" }}
              >
                {best === undefined ? "—" : clock(best)}
              </T>
            </Button>
          );
        })}
        {failure ? (
          <T>Couldn’t check past splits.</T>
        ) : (
          <Assessment history={history} seconds={seconds} plan={plan} />
        )}
        {(undo || canRelease) && (
          <Row style={{ justifyContent: "flex-end", gap: 6 }}>
            {canRelease && (
              <Action
                label="Unlock all"
                kind="plain"
                press={() =>
                  save({
                    ...plan,
                    custom: {
                      weights: pattern(plan).weights,
                      fixed: fixed.map(() => null),
                    },
                  })
                }
              />
            )}
            {undo && (
              <Action
                label="Undo"
                kind="plain"
                press={() => {
                  targets.undo(id);
                  say("");
                  toggleDistance(false);
                }}
              />
            )}
          </Row>
        )}
      </Card>
      <View style={{ gap: 8 }}>
        <Row style={{ gap: 10 }}>
          <Button
            label="Choose saved attempt"
            press={() => choose(!choosing)}
            style={{
              flexDirection: "row",
              gap: 8,
              backgroundColor: c.panel,
              borderRadius: 16,
              paddingHorizontal: 14,
              flex: 1,
              minHeight: 52,
            }}
          >
            <View style={{ flex: 1 }}>
              <T size={13} color={c.sub} fit>
                {date(attempt)}
              </T>
              <T display size={16} fit>
                {attempt === stats.latest ? "Latest · " : ""}
                {clock(attempt.duration)}
              </T>
            </View>
            <ChevronDown color={c.sub} size={18} />
          </Button>
          <Action
            label={"Replay vs " + clock(goal) + " target"}
            kind="primary"
            text="Replay"
            icon={Play}
            press={() => {
              start(attempt, targetGhost(attempt, { distance, seconds }));
            }}
          />
        </Row>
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
      </View>
      {editing !== undefined && (
        <TimeEditor
          plan={plan}
          key={editing}
          best={history?.sections.map((s) => s.best)}
          index={editing}
          close={() => edit(undefined)}
          apply={save}
        />
      )}
    </>
  );
}
