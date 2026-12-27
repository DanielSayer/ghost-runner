import { keys } from "../storage/banks";
import Storage from "../storage/storage";
import { useEffect, useState, useRef } from "react";
import { Plan, validPlan } from "./plan";

type Plans = Record<string, Plan>;
const write = async (plans: Plans) =>
  Storage.setItem(keys.targets, JSON.stringify(plans));

export function useTargets() {
  const [plans, setPlans] = useState<Plans>({});
  const [status, setStatus] = useState<
    "loading" | "unavailable" | "saving" | "failed" | "saved"
  >("loading");
  const [retry, reload] = useState(0);
  const [invalid, flag] = useState<string[]>([]);
  const [past, record] = useState<Record<string, Plan[]>>({});
  const latest = useRef(plans);
  useEffect(() => {
    let active = true;
    Storage.getItem(keys.targets)
      .then((raw) => {
        if (!active) return;
        const values: unknown = JSON.parse(raw ?? "{}");
        if (!values || typeof values !== "object" || Array.isArray(values))
          throw Error("Invalid targets");
        const valid: Plans = Object.create(null);
        const invalidIds: string[] = [];
        const entries: [string, unknown][] = Object.entries(values);
        for (const [id, value] of entries) {
          if (validPlan(value)) valid[id] = value;
          else invalidIds.push(id);
        }
        flag(invalidIds);
        latest.current = valid;
        setPlans(valid);
        setStatus("saved");
      })
      .catch(() => {
        if (active) setStatus("unavailable");
      });
    return () => {
      active = false;
    };
  }, [retry]);
  function save(id: string, plan: Plan, previous?: Plan) {
    if (status === "loading" || status === "unavailable") return;
    if (previous && JSON.stringify(previous) !== JSON.stringify(plan))
      record((old) => ({
        ...old,
        [id]: [previous, ...(old[id] ?? [])].slice(0, 10),
      }));
    flag((ids) => ids.filter((k) => k !== id));
    const next = { ...latest.current, [id]: plan };
    latest.current = next;
    setPlans(next);
    persist(next);
  }
  function persist(next: Plans) {
    setStatus("saving");
    write(next).then(
      () => {
        if (latest.current === next) setStatus("saved");
      },
      () => {
        if (latest.current === next) setStatus("failed");
      },
    );
  }
  function undo(id: string) {
    const [plan, ...rest] = past[id] ?? [];
    if (!plan) return;
    record((old) => ({ ...old, [id]: rest }));
    save(id, plan);
  }
  return {
    plans,
    status,
    save,
    past,
    undo,
    invalid,
    retry: () => {
      if (status === "failed") return persist(latest.current);
      if (status !== "unavailable") return;
      setStatus("loading");
      reload((i) => i + 1);
    },
  };
}
