import { useEffect, useMemo, useState } from "react";
import {
  useLibrary,
  useSessionTargets,
  useSessionSegments,
} from "../library/session";
import { keys } from "../storage/banks";
import Storage from "../storage/storage";
import { useWork } from "../work/useWork";
import { achievements } from "./achievements";
import { orderedWriter } from "../storage/orderedWriter";

type Profile = { pins: string[]; birthday?: string };
const write = orderedWriter((p: Profile) =>
  Storage.setItem(keys.cabinet, JSON.stringify(p)),
);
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
    () => achievements(groups, birthday, plans, results),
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
