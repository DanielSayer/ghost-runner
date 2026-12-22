import { useSyncExternalStore } from "react";
import type { Fix } from "../engine/race";
import type { replayClock } from "./replayClock";

export type Runners = {
  clock: ReturnType<typeof replayClock>;
  at: (time: number) => [Fix, Fix];
};

const idle = () => () => {};
const zero = () => 0;

export function useRunners(runners?: Runners) {
  const time = useSyncExternalStore(
    runners?.clock.subscribe ?? idle,
    runners?.clock.read ?? zero,
    runners?.clock.read ?? zero,
  );
  return runners?.at(time);
}
