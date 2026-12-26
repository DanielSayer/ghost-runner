import type { Run } from "../engine/recording";
import { sample } from "../engine/sampling";
import { streak } from "./calendar";
import type { Score } from "./ledger";

export function pacing() {
  const records = new Map<number, number>(),
    pbWeeks = streak();
  return (run: Run, week: number, score: Score) => {
    const time = (d: number) =>
      run.distance >= d ? sample(run, "d", d).t : Infinity;
    const five = time(5000),
      ten = time(10000);
    score("Breaking Thirty", five < 1800);
    score("The Twenty-Five Club", five < 1500);
    score("Breaking Twenty", five < 1200);
    score("Speed Demon", five < 1080);
    score("Beat the Hour", ten < 3600);
    score("Nifty Fifty", ten < 3000);
    score("Forty Below", ten < 2400);
    score("Double Trouble", time(21097.5) < 7200);
    score("The Four Hour Club", time(42195) < 14400);
    let improved = 0;
    for (const d of [1000, 3000, 5000, 10000, 21097.5, 42195]) {
      if (run.distance < d) break;
      const best = records.get(d),
        t = Math.round(time(d));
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
    if (run.distance >= 5000) {
      if (time(run.distance / 2) > run.duration / 2) {
        score("Negative Split");
        if (run.distance >= 21097.5) score("The Long Game");
      }
      if (Math.abs(2 * time(2500) - five) <= 1) score("Perfectly Balanced");
    }
    const splits: number[] = [];
    let previous = 0,
      alternating = 0,
      sign = 0;
    for (let d = 1000; d <= run.distance; d += 1000) {
      const t = time(d),
        split = Math.round(t - previous);
      previous = t;
      const change = Math.sign(split - splits.at(-1)!);
      if (change === 0) score("Seeing Double");
      alternating =
        change && change === -sign ? alternating + 1 : change ? 1 : 0;
      if (alternating >= 9) score("Consistently Inconsistent");
      sign = change;
      splits.push(split);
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
    if (splits[0] - splits.at(-1)! >= 30) score("Empty the Tank");
  };
}
