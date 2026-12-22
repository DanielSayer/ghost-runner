import { useSyncExternalStore } from "react";
import type { Runners } from "./mapProps";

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
