import { useEffect, useMemo, useState } from "react";
import {
  useLibrary,
  useSessionTargets,
  useSessionSegments,
} from "../library/session";
import { keys } from "../storage/banks";
import Storage from "../storage/storage";
import { useWork } from "../work/useWork";
import { achievements, type Collection, type Group } from "./achievements";
import { orderedWriter } from "../storage/orderedWriter";

type Profile = { pins: string[]; birthday?: string };
const write = orderedWriter((p: Profile) =>
  Storage.setItem(keys.cabinet, JSON.stringify(p)),
);
// Opening the cabinet from an import receipt should reuse the completed work.
// Replacing the groups on a library edit releases the entire cache entry.
type Inputs = Parameters<typeof achievements>;
const collections = new WeakMap<
  Group[],
  { birthday?: string; plans: Inputs[2]; results: Inputs[3]; value: Collection }
>();
function* calculate(...[groups, birthday, plans, results]: Inputs) {
  const last = collections.get(groups);
  if (
    last &&
    last.birthday === birthday &&
    last.plans === plans &&
    last.results === results
  )
    return last.value;
  const value = yield* achievements(groups, birthday, plans, results);
  collections.set(groups, { birthday, plans, results, value });
  return value;
}
export function useCabinet() {
  const { groups } = useLibrary();
  const { plans } = useSessionTargets();
  const { results } = useSessionSegments();
  const [profile, set] = useState<Profile>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    Storage.getItem(keys.cabinet)
      .then((raw) => {
        if (!active) return;
        const p: Profile = JSON.parse(raw ?? '{"pins":[]}');
        if (
          !Array.isArray(p.pins) ||
          !p.pins.every((t) => typeof t === "string") ||
          p.pins.length > 3
        )
          throw Error();
        set(p);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const birthday = profile?.birthday;
  const work = useMemo(
    () => calculate(groups, birthday, plans, results),
    [groups, birthday, plans, results],
  );
  const { value, failure } = useWork(work);
  function save(p: Profile) {
    set(p);
    fail(false);
    write(p).catch(() => fail(true));
  }
  return { profile, save, error, value, failure };
}
