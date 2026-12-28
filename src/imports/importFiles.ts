import { limits, pause, type Source } from "./sources";
import { zipEntries } from "./zip";
import { strFromU8 } from "fflate";
import { ProviderError } from "./activityProvider";
import { RecordingError } from "../engine/recording";
import { fit, gpx } from "./decode";
import type { Run } from "../engine/recording";
import type { Outcome } from "./results";

export type Picked = { name: string } & ({ run: Run } | { error: string });

const invalid =
  "Could not read this recording. Export the original FIT or a GPX with GPS points and timestamps, then try again.";
function unsupported(name: string) {
  return /\.tcx$/i.test(name)
    ? "TCX is not supported. Export as FIT instead."
    : "Choose a FIT, GPX or ZIP file, rather than a link or screenshot.";
}
function recording(name: string, bytes: Uint8Array, indoor?: boolean): Picked {
  try {
    const title = name
      .split(" / ")
      .pop()!
      .replace(/\.[^.]+$/, "");
    return {
      name,
      run: /\.fit$/i.test(name)
        ? fit(title, bytes, indoor)
        : gpx(title, strFromU8(bytes)),
    };
  } catch (e) {
    return {
      name,
      error:
        e instanceof RecordingError
          ? `${e.message} Export the original activity again.`
          : invalid,
    };
  }
}
const sourceFailure = {
  zip: "Could not open ZIP (maximum 32 MB, 2000 entries). Unzip it in Files or export a smaller archive; password-protected and ZIP64 archives are not supported.",
  plain:
    "Could not read file (maximum 8 MB). Save it to your phone first, then choose it again.",
};
const selectionLimit =
  "Import limit reached (200 files / 64 MB). Choose a smaller selection.";

async function expand(source: Source) {
  const { name } = source;
  if (!/\.(fit|gpx|zip)$/i.test(name)) return { error: unsupported(name) };
  const zip = /\.zip$/i.test(name);
  const failure = zip ? sourceFailure.zip : sourceFailure.plain;
  const max = zip ? limits.archive : limits.file;
  if (source.size != null && source.size > max) return { error: failure };
  try {
    const bytes = await source.read();
    if (bytes.length > max) return { error: failure };
    if (!zip) return { bytes };
    const entries = zipEntries(bytes).filter(
      (e) =>
        !e.name.endsWith("/") &&
        !e.name
          .split("/")
          .some((part) => part.startsWith(".") || part === "__MACOSX"),
    );
    return entries.length
      ? { entries }
      : {
          error:
            "No activity files in this ZIP. Export your activities as FIT.",
        };
  } catch (error) {
    return { error: error instanceof ProviderError ? error.message : failure };
  }
}

function importBudget() {
  let count = 0;
  let total = 0;
  return {
    nextFile: () => ++count <= limits.files,
    reserve(size: number) {
      if (total + size > limits.total) return false;
      total += size;
      return true;
    },
  };
}

async function readArchive(
  name: string,
  entries: ReturnType<typeof zipEntries>,
  budget: ReturnType<typeof importBudget>,
  progress: (message: string) => void,
  result: Picked[],
) {
  for (const [i, entry] of entries.entries()) {
    const label = `${name} / ${entry.name}`;
    if (!budget.nextFile()) {
      result.push({
        name,
        error:
          "Import limit reached (200 files / 64 MB). Split the archive or selection and import the rest.",
      });
      break;
    }
    progress(`Reading ${i + 1} of ${entries.length} in ${name}`);
    await pause();
    const error = !/\.(fit|gpx)$/i.test(entry.name)
      ? /\.zip$/i.test(entry.name)
        ? "Nested ZIPs are not opened. Choose the inner ZIP separately."
        : unsupported(entry.name)
      : entry.size > limits.file
        ? "Activity exceeds 8 MB. Export a smaller individual activity."
        : !budget.reserve(entry.size)
          ? "Import limit reached (64 MB). Import this activity separately."
          : undefined;
    if (error) {
      result.push({ name: label, error });
      continue;
    }
    try {
      result.push(recording(label, await entry.read()));
    } catch {
      result.push({
        name: label,
        error:
          "Damaged, encrypted or unsupported ZIP entry. Export this activity separately as FIT.",
      });
    }
  }
}

export async function readSources(
  sources: Source[],
  progress: (message: string) => void = () => {},
): Promise<Picked[]> {
  const result: Picked[] = [];
  const budget = importBudget();
  for (const source of sources.slice(0, limits.files)) {
    const { name } = source;
    progress(`Reading ${name}`);
    await pause();
    const expanded = await expand(source);
    if (expanded.error !== undefined)
      result.push({ name, error: expanded.error });
    else if (expanded.entries)
      await readArchive(name, expanded.entries, budget, progress, result);
    else if (budget.nextFile() && budget.reserve(expanded.bytes.length))
      result.push(recording(name, expanded.bytes, source.indoor));
    else result.push({ name, error: selectionLimit });
  }
  if (sources.length > limits.files)
    result.push({
      name: "Selection",
      error: "Choose at most 200 files at a time.",
    });
  return result;
}
export function importSummary(outcomes: Outcome[]) {
  return (
    [
      ["Imported", "imported"],
      ["Refreshed", "updated"],
      ["Already saved", "already saved"],
      ["Failed", "failed"],
    ] as const
  )
    .flatMap(([status, label]) => {
      const n = outcomes.filter((o) => o.status === status).length;
      return n ? [`${n} ${label}`] : [];
    })
    .join(" · ");
}
