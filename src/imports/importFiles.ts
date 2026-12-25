import { limits, pause, type Source } from "./sources";
import { zipEntries } from "./zip";
import { strFromU8 } from "fflate";
import { ProviderError } from "./activityProvider";
import { fit, gpx } from "./decode";
import type { Picked, Outcome } from "../library/catalog";

const invalid =
  "Could not read this recording. Export the original FIT or a GPX with GPS points and timestamps, then try again.";
export function unsupported(name: string) {
  return /\.tcx$/i.test(name)
    ? "TCX is not supported. Export as FIT instead."
    : "Choose a FIT, GPX or ZIP file, rather than a link or screenshot.";
}
function recording(name: string, bytes: Uint8Array): Picked {
  try {
    const title = name
      .split(" / ")
      .pop()!
      .replace(/\.[^.]+$/, "");
    return {
      name,
      run: /\.fit$/i.test(name)
        ? fit(title, bytes)
        : gpx(title, strFromU8(bytes)),
    };
  } catch (e) {
    return {
      name,
      error:
        e instanceof Error &&
        /^(Choose |Check GPS|Invalid |Could not decode)/.test(e.message)
          ? `${e.message} Export the original activity again.`
          : invalid,
    };
  }
}
export async function readSources(
  sources: Source[],
  progress: (message: string) => void = () => {},
): Promise<Picked[]> {
  const result: Picked[] = [];
  let total = 0,
    count = 0;
  for (const source of sources.slice(0, limits.files)) {
    const name = source.name;
    progress(`Reading ${name}`);
    await pause();
    try {
      if (!/\.(fit|gpx|zip)$/i.test(name)) {
        result.push({ name, error: unsupported(name) });
        continue;
      }
      const zip = /\.zip$/i.test(name),
        max = zip ? limits.archive : limits.file;
      if (source.size != null && source.size > max) throw Error("size");
      const bytes = await source.read();
      if (bytes.length > max) throw Error("size");
      if (!zip) {
        if (++count > limits.files || total + bytes.length > limits.total) {
          result.push({
            name,
            error:
              "Import limit reached (200 files / 64 MB). Choose a smaller selection.",
          });
          continue;
        }
        total += bytes.length;
        result.push(recording(name, bytes));
        continue;
      }
      const list = zipEntries(bytes).filter(
        (e) =>
          !e.name.endsWith("/") &&
          !e.name
            .split("/")
            .some((part) => part.startsWith(".") || part === "__MACOSX"),
      );
      if (!list.length)
        result.push({
          name,
          error:
            "No activity files in this ZIP. Export your activities as FIT.",
        });
      for (let i = 0; i < list.length; i++) {
        const e = list[i],
          label = `${name} / ${e.name}`;
        if (++count > limits.files) {
          result.push({
            name,
            error:
              "Import limit reached (200 files / 64 MB). Split the archive or selection and import the rest.",
          });
          break;
        }
        progress(`Reading ${i + 1} of ${list.length} in ${name}`);
        await pause();
        if (!/\.(fit|gpx)$/i.test(e.name)) {
          result.push({
            name: label,
            error: /\.zip$/i.test(e.name)
              ? "Nested ZIPs are not opened. Choose the inner ZIP separately."
              : unsupported(e.name),
          });
          continue;
        }
        if (e.size > limits.file) {
          result.push({
            name: label,
            error:
              "Activity exceeds 8 MB. Export a smaller individual activity.",
          });
          continue;
        }
        if (total + e.size > limits.total) {
          result.push({
            name: label,
            error:
              "Import limit reached (64 MB). Import this activity separately.",
          });
          continue;
        }
        total += e.size;
        try {
          result.push(recording(label, await e.read()));
        } catch {
          result.push({
            name: label,
            error:
              "Damaged, encrypted or unsupported ZIP entry. Export this activity separately as FIT.",
          });
        }
      }
    } catch (error) {
      if (error instanceof ProviderError) {
        result.push({ name, error: error.message });
        continue;
      }
      result.push({
        name,
        error: /\.zip$/i.test(name)
          ? "Could not open ZIP (maximum 32 MB, 2000 entries). Unzip it in Files or export a smaller archive; password-protected and ZIP64 archives are not supported."
          : "Could not read file (maximum 8 MB). Save it to your phone first, then choose it again.",
      });
    }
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
