import { hasRoute, identity, type Run } from "../engine/recording";
import { routeMismatch, routeTraces } from "../engine/alignment";

// Bump when coverage, projection or verdict rules change.
const key = "ghost-route-matches-v1";
export type MatchStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

// Hash the bits. Printing every distance costs as much as identity itself.
function distanceHash(run: Run) {
  const distances = new Float64Array(run.points.length);
  for (let i = 0; i < distances.length; i++) distances[i] = run.points[i].d;
  const bits = new Uint32Array(distances.buffer);
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < bits.length; i++) {
    a = Math.imul(a ^ bits[i], 16777619);
    b = Math.imul(b, 33) ^ bits[i];
  }
  return [a, b];
}

const fingerprints = new WeakMap<Run, string>();
function fingerprint(run: Run) {
  let id = fingerprints.get(run);
  if (!id) {
    // Identity uses absolute fix times. A watch refresh can extend either
    // session edge, and legacy saves supply their own cumulative distances.
    const p = run.points;
    id = [
      identity(run),
      run.distance,
      p[0].t > 30,
      run.duration - p[p.length - 1].t > 30,
      ...distanceHash(run),
    ].join("/");
    fingerprints.set(run, id);
  }
  return id;
}

export function newestRoutes(runs: Run[]) {
  return runs.filter(hasRoute).sort((a, b) => b.start - a.start);
}

// Keep the compact table in memory too. Only ad hoc comparisons outside
// the saved library need a separate WeakMap entry per pair.
const saved = new WeakMap<Run, { table: Table; index: number }>();
const matches = new WeakMap<Run, WeakMap<Run, string | null>>();
function remember(a: Run, b: Run, reason: string | null) {
  let row = matches.get(a);
  if (!row) matches.set(a, (row = new WeakMap()));
  row.set(b, reason);
}

export function mismatch(a: Run, b: Run) {
  const x = saved.get(a),
    y = saved.get(b);
  if (x && y && x.table === y.table && x.index !== y.index) {
    const code =
      x.table.rows[Math.max(x.index, y.index)][Math.min(x.index, y.index)];
    return x.table.reasons[Number(code)];
  }
  const cached = matches.get(a)?.get(b);
  if (cached !== undefined) return cached;
  const reason = routeMismatch(a, b) ?? null;
  remember(a, b, reason);
  remember(b, a, reason);
  return reason;
}

function checksum(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++)
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash;
}

type Table = { ids: string[]; reasons: (string | null)[]; rows: string[] };
function decode(raw: string | null): Table | undefined {
  if (!raw) return;
  const [hash, body] = JSON.parse(raw);
  if (typeof body !== "string" || checksum(body) !== hash) return;
  const { ids, reasons, rows }: Table = JSON.parse(body);
  if (
    !Array.isArray(reasons) ||
    reasons.length > 10 ||
    reasons[0] !== null ||
    !reasons.slice(1).every((r) => typeof r === "string" && r.length)
  )
    return;
  const valid = new RegExp("^[0-" + (reasons.length - 1) + "]*$");
  if (
    !Array.isArray(ids) ||
    !Array.isArray(rows) ||
    !ids.every((id) => typeof id === "string") ||
    rows.length !== ids.length ||
    !rows.every(
      (row, i) =>
        typeof row === "string" && row.length === i && valid.test(row),
    )
  )
    return;
  return { ids, reasons, rows };
}

// Android resumes a timer on the next frame, so short slices mostly wait.
const slice = 50;

// Row i holds one digit for each newer recording. Prepare even cross-course
// pairs so an insertion that changes the greedy groups never needs old GPS.
export async function prepareMatches(runs: Run[], store: MatchStorage) {
  let old: Table | undefined;
  try {
    old = decode(await store.getItem(key));
  } catch {
    /* Disposable. */
  }
  const routes = newestRoutes(runs);
  const ids = routes.map(fingerprint);
  function attach(table: Table) {
    routes.forEach((run, index) => saved.set(run, { table, index }));
  }
  if (
    old &&
    ids.length === old.ids.length &&
    ids.every((id, i) => id === old.ids[i])
  ) {
    attach(old);
    return { computed: 0, persist: async () => {} };
  }
  const index = new Map(old?.ids.map((id, i) => [id, i]));
  const prior = ids.map((id) => index.get(id) ?? -1);
  const reasons: (string | null)[] = [null];
  const rows: string[] = [];
  // Release the flat traces as soon as this batch is complete.
  const traces = routeTraces();
  let computed = 0;
  let deadline = Date.now() + slice;
  for (let i = 0; i < routes.length; i++) {
    let row = "";
    for (let j = 0; j < i; j++) {
      // Projection follows progress in one direction. Reuse only in the
      // same order as a fresh grouping, including ties on start time.
      const digit = old?.rows[prior[i]]?.[prior[j]];
      let reason =
        digit === undefined ? undefined : old?.reasons[Number(digit)];
      if (reason === undefined) {
        reason = routeMismatch(routes[i], routes[j], traces) ?? null;
        computed++;
        if (Date.now() >= deadline) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          deadline = Date.now() + slice;
        }
      }
      let code = reasons.indexOf(reason);
      if (code < 0) code = reasons.push(reason) - 1;
      row += code;
    }
    rows.push(row);
  }
  const table = { ids, reasons, rows };
  attach(table);
  return {
    computed,
    async persist() {
      try {
        const body = JSON.stringify(table);
        await store.setItem(key, JSON.stringify([checksum(body), body]));
      } catch {
        /* Cache failures must never fail a load or save. */
      }
    },
  };
}
