import Storage from "@react-native-async-storage/async-storage";
import { useEffect, useState, useRef } from "react";
import { orderedWriter } from "../library/catalog";
import { Plan, validPlan } from "./plan";

const key = "ghost-targets-v1";
type Plans = Record<string, Plan>;
const write = orderedWriter((plans: Plans) =>
  Storage.setItem(key, JSON.stringify(plans)),
);

export function useTargets() {
  const [plans, setPlans] = useState<Plans>({});
  const [status, setStatus] = useState<
    "loading" | "unavailable" | "saving" | "failed" | "saved"
  >("loading");
  const latest = useRef(plans);
  useEffect(() => {
    let active = true;
    Storage.getItem(key)
      .then((raw) => {
        if (!active) return;
        const values = JSON.parse(raw ?? "{}");
        if (
          !values ||
          typeof values !== "object" ||
          Array.isArray(values) ||
          !Object.values<Plan>(values).every(validPlan)
        )
          throw Error("Invalid targets");
        setPlans((latest.current = values));
        setStatus("saved");
      })
      .catch(() => {
        if (active) setStatus("unavailable");
      });
    return () => {
      active = false;
    };
  }, []);
  function save(id: string, plan: Plan) {
    if (status === "loading" || status === "unavailable") return;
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
  return { plans, status, save };
}
