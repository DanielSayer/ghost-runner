import type { Run } from "../engine/recording";
import { objectives, series, type Goal, type Category } from "./catalogue";

export type Medal = {
  title: string;
  description: string;
  category: Category;
  family: string;
  unit: string;
  target: number;
  progress: number;
  tier: number;
  run?: Run;
  ghost?: Run;
  editions: Run[];
};
export function earnedOn(medal: Medal, matches: (run: Run) => boolean) {
  return !!medal.run && (matches(medal.run) || medal.editions.some(matches));
}
export type Score = (goal: Goal, value?: boolean | number, ghost?: Run) => void;
export function ledger() {
  const medals: Medal[] = [];
  const byGoal = new Map<string, Medal[]>();
  function add(
    key: string,
    category: Category,
    family: string,
    title: string,
    description: string,
    target = 1,
    unit = "",
    tier = 0,
  ) {
    const medal: Medal = {
      category,
      family,
      title,
      description,
      target,
      unit,
      tier,
      progress: 0,
      editions: [],
    };
    medals.push(medal);
    byGoal.set(key, [...(byGoal.get(key) ?? []), medal]);
  }
  for (const [key, [name, unit, levels, titles]] of Object.entries(series)) {
    levels.forEach((n, i) => {
      const label =
        n.toLocaleString("en-AU", { maximumFractionDigits: 4 }) + " " + unit;
      const descriptions: Record<keyof typeof series, string> = {
        km:
          "Run " +
          label +
          " in total" +
          (n === 40075
            ? ", the distance around Earth at the equator."
            : n === 4000
              ? ", roughly the width of Australia."
              : "."),
        runs: n === 1 ? "Log your first run." : "Log " + label + ".",
        long: "Cover " + label + " in one run.",
        hours: "Accumulate " + (n === 1 ? "one hour" : label) + " of running.",
        duration: "Run for at least " + (n === 1 ? "one hour" : label) + ".",
        climb: "Accumulate " + label + " of ascent.",
        hill: "Climb " + label + " in one run.",
        courses: "Complete " + label + ".",
        visits: "Complete the same course " + n + " times.",
        wins:
          "Beat your previous course attempt " +
          (n === 1 ? "once." : n + " times."),
        weeks: "Run every week for " + label + ".",
      };
      add(
        key,
        "Milestones",
        name,
        titles[i],
        descriptions[key as keyof typeof series],
        n,
        unit,
        i,
      );
    });
  }
  for (const [category, items] of Object.entries(objectives)) {
    for (const [title, rule] of Object.entries(items)) {
      const [description, target] = typeof rule === "string" ? [rule, 1] : rule;
      add(title, category as Category, title, title, description, target);
    }
  }
  let earned = 0;
  function forRun(run: Run): Score {
    return (key, value = true, ghost) => {
      for (const m of byGoal.get(key)!) {
        m.progress = Math.min(m.target, Math.max(m.progress, Number(value)));
        if (Number(value) < m.target) continue;
        if (!m.run) {
          m.run = run;
          m.ghost = ghost;
          earned++;
        }
        if (m.category === "Calendar" && m.target === 1) {
          const year = (r: Run) => new Date(r.start * 1000).getFullYear();
          if (!m.editions.length || year(m.editions.at(-1)!) !== year(run))
            m.editions.push(run);
        }
      }
    };
  }
  return {
    medals,
    forRun,
    get earned() {
      return earned;
    },
  };
}
