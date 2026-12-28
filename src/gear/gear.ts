import { identity, type Run } from "../engine/recording";

export type Shoe = {
  id: string;
  name: string;
  starting: number;
  limit: number;
  retired: boolean;
  isDefault: boolean;
};

export type Gear = {
  shoes: Shoe[];
  // An explicit clear wins over an older assignment during restore.
  assignments: Record<string, string | null>;
};
export const emptyGear: Gear = { shoes: [], assignments: {} };
export const maxName = 50;
export const maxMetres = 100_000_000;

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function validateGear(
  value: unknown,
  runs: Run[],
): asserts value is Gear {
  function check(ok: unknown): asserts ok {
    if (!ok) throw Error("Invalid shoe data.");
  }
  check(
    object(value) &&
      Object.keys(value).every((k) => k === "shoes" || k === "assignments"),
  );
  check(Array.isArray(value.shoes) && object(value.assignments));
  const shoes = new Set<string>();
  let hasDefault = false;
  for (const s of value.shoes) {
    check(
      object(s) &&
        Object.keys(s).every((k) =>
          ["id", "name", "starting", "limit", "retired", "isDefault"].includes(
            k,
          ),
        ),
    );
    check(
      typeof s.id === "string" &&
        /^[a-zA-Z0-9-]{1,80}$/.test(s.id) &&
        !shoes.has(s.id),
    );
    check(
      typeof s.name === "string" && s.name.trim() && s.name.length <= maxName,
    );
    check(
      typeof s.starting === "number" &&
        s.starting >= 0 &&
        s.starting <= maxMetres,
    );
    check(typeof s.limit === "number" && s.limit >= 1 && s.limit <= maxMetres);
    check(typeof s.retired === "boolean" && typeof s.isDefault === "boolean");
    if (s.isDefault) {
      check(!hasDefault && !s.retired);
      hasDefault = true;
    }
    shoes.add(s.id);
  }
  const ids = new Set(runs.map(identity));
  for (const [run, shoe] of Object.entries(value.assignments))
    check(
      ids.has(run) &&
        (shoe === null || (typeof shoe === "string" && shoes.has(shoe))),
    );
}

export type GearEdit =
  | { action: "save"; shoe: Shoe }
  | { action: "delete"; id: string }
  | { action: "assign"; id: string | null; runIds: string[] };

export function editGear(gear: Gear, edit: GearEdit): Gear {
  const { shoes, assignments } = gear;
  switch (edit.action) {
    case "save": {
      const shoe = edit.shoe;
      const next = shoes.map((s) =>
        s.id === shoe.id
          ? shoe
          : shoe.isDefault && s.isDefault
            ? { ...s, isDefault: false }
            : s,
      );
      if (!shoes.some((s) => s.id === shoe.id)) next.push(shoe);
      return { shoes: next, assignments };
    }
    case "delete":
      return {
        shoes: shoes.filter((s) => s.id !== edit.id),
        assignments: Object.fromEntries(
          Object.entries(assignments).map(([run, id]) => [
            run,
            id === edit.id ? null : id,
          ]),
        ),
      };
    case "assign": {
      if (
        edit.id !== null &&
        !shoes.some((s) => s.id === edit.id && !s.retired)
      )
        throw Error("Choose an active pair.");
      const next = { ...assignments };
      for (const run of edit.runIds) next[run] = edit.id;
      return { shoes, assignments: next };
    }
  }
}

export function mergeGear(local: Gear, incoming: Gear): Gear {
  const known = new Set(local.shoes.map((s) => s.id));
  const keepDefault = local.shoes.length > 0;
  const added = incoming.shoes
    .filter((s) => !known.has(s.id))
    .map((s) => (keepDefault ? { ...s, isDefault: false } : s));
  return {
    shoes: [...local.shoes, ...added],
    assignments: { ...incoming.assignments, ...local.assignments },
  };
}

export function shoeTotals({ shoes, assignments }: Gear, runs: Run[]) {
  const totals = new Map(
    shoes.map((shoe) => [shoe.id, { shoe, count: 0, distance: shoe.starting }]),
  );
  for (const run of runs) {
    const id = assignments[identity(run)];
    const entry = id && totals.get(id);
    if (entry) {
      entry.count++;
      entry.distance += run.distance;
    }
  }
  return [...totals.values()].map((entry) => ({
    ...entry,
    wear: entry.distance / entry.shoe.limit,
  }));
}
export type ShoeTotal = ReturnType<typeof shoeTotals>[number];
