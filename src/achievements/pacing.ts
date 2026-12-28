import { bestEffort } from "../engine/bestEffort";
import type { Run } from "../engine/recording";
import { sample } from "../engine/sampling";
import { streak } from "./calendar";
import type { Score } from "./ledger";

export function pacing() {
  const records = new Map<number, number>(),
    pbWeeks = streak();
  return function* (run: Run, week: number, score: Score) {
    let improved = 0;
    for (const d of [1000, 3000, 5000, 10000, 21097.5, 42195]) {
      if (run.distance < d) break;
      const elapsed = yield* bestEffort(run, d);
      if (elapsed === undefined) continue;
      if (d === 5000) {
        score("Breaking Thirty", elapsed < 1800);
        score("The Twenty-Five Club", elapsed < 1500);
        score("Breaking Twenty", elapsed < 1200);
        score("Speed Demon", elapsed < 1080);
      } else if (d === 10000) {
        score("Beat the Hour", elapsed < 3600);
        score("Nifty Fifty", elapsed < 3000);
        score("Forty Below", elapsed < 2400);
      } else if (d === 21097.5) score("Double Trouble", elapsed < 7200);
      else if (d === 42195) score("The Four Hour Club", elapsed < 14400);
      const best = records.get(d),
        t = Math.round(elapsed);
      if (best === undefined || t < best) {
        if (best !== undefined) {
          improved++;
          if (d === 5000 && best - t >= 60) score("A Minute Better");
        }
        records.set(d, t);
      }
    }
    if (improved) score("A Good Month", pbWeeks(week));
    if (improved >= 3) score("Record Breaker");

    // Pacing challenges describe specific parts of the original run.
    const time = (d: number) => sample(run, "d", d).t;
    if (run.distance >= 5000 && Math.abs(2 * time(2500) - time(5000)) <= 1)
      score("Perfectly Balanced");
    if (run.distance >= 5000 && time(run.distance / 2) > run.duration / 2) {
      score("Negative Split");
      if (run.distance >= 21097.5) score("The Long Game");
    }
    const splits: number[] = [];
    let previous = 0,
      alternating = 0,
      sign = 0;
    for (let d = 1000; d <= run.distance; d += 1000) {
      const t = time(d),
        split = Math.round(t - previous);
      previous = t;
      const prior = splits.at(-1);
      splits.push(split);
      if (prior === undefined) continue;
      const change = Math.sign(split - prior);
      if (change === 0) score("Seeing Double");
      alternating =
        change && change === -sign ? alternating + 1 : change ? 1 : 0;
      if (alternating >= 9) score("Consistently Inconsistent");
      sign = change;
      if (splits.length >= 3 && splits.slice(-3).every((s) => s === split))
        score("Human Stopwatch");
      if (splits.length >= 5) {
        const last = splits.slice(-5);
        if (Math.max(...last) - Math.min(...last) <= 5) score("Metronome");
        if (last.every((s, i) => !i || s < last[i - 1]))
          score("Building Momentum");
      }
    }
    if (splits.length >= 5 && splits[4] < Math.min(...splits.slice(0, 4)))
      score("Saved the Best for Last");
    if (splits.length >= 10 && splits[0] < Math.min(...splits.slice(1, 10)))
      score("Out of the Gates");
    if (splits.length >= 2 && splits[0] - splits[splits.length - 1] >= 30)
      score("Empty the Tank");
  };
}
