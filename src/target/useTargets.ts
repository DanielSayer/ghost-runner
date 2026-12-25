import { keys } from "../settings/banks";
import { orderedWriter } from "../settings/orderedWriter";
import Storage from "../settings/storage";
import { useEffect, useState, useRef } from "react";
import { Plan, validPlan } from "./plan";

type Plans = Record<string, Plan>;
const write = orderedWriter((plans: Plans) =>
  Storage.setItem(keys.targets, JSON.stringify(plans)),
);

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
        const values = JSON.parse(raw ?? "{}");
        if (!values || typeof values !== "object" || Array.isArray(values))
          throw Error("Invalid targets");
        const entries = Object.entries<Plan>(values);
        flag(entries.filter(([, p]) => !validPlan(p)).map(([id]) => id));
        setPlans(
          (latest.current = Object.fromEntries(
            entries.filter(([, p]) => validPlan(p)),
          )),
        );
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
      setStatus("loading");
      reload((i) => i + 1);
    },
  };
}
