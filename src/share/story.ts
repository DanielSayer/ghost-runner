import { compare } from "../engine/alignment";
import { sample } from "../engine/sampling";
import type { Run } from "../engine/recording";

// Race data sent to the renderer alongside the display unit. No activity objects, GPS or labels.
export function story(you: Run, ghost: Run) {
  const race = compare(you, ghost);
  if (
    !race.matches ||
    ghost.target ||
    you.target ||
    ghost.composite ||
    you.composite
  )
    throw Error("Choose two recorded runs on the same course.");
  const gaps = Array.from({ length: 501 }, (_, i) =>
    Number(race.gap((you.distance * i) / 500).toFixed(3)),
  );
  const margin = ghost.duration - you.duration;
  gaps[0] = 0;
  gaps[500] = margin;
  // Largest sampled deficit of the eventual winner. In a wire-to-wire
  // race show the largest lead instead, without claiming a pass.
  const side = Math.sign(margin) || 1;
  const worst = gaps.reduce((a, b) => (side * b < side * a ? b : a));
  const peak = gaps.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  const moment = Math.abs(worst) >= 2 ? worst : peak;
  return {
    metres: Math.round(you.distance),
    times: [you.duration, ghost.duration],
    splits: gaps.map((_, i) => sample(you, "d", (you.distance * i) / 500).t),
    gaps,
    moment: gaps.indexOf(moment),
  };
}
