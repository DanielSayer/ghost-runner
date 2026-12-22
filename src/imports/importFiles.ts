import { Inflate, strFromU8 } from "fflate";
import { ProviderError } from "./activityProvider";
import { fit, gpx } from "./decode";
import type { Picked, Outcome } from "../library/catalog";

export const limits = {
  files: 200,
  file: 8 * 1024 * 1024,
  archive: 32 * 1024 * 1024,
  total: 64 * 1024 * 1024,
};
export type Source = {
  name: string;
  size?: number;
  read: () => Promise<Uint8Array>;
};
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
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
// Read the central directory before inflating. Nothing is extracted to disk.
function entries(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (
    end >= Math.max(0, bytes.length - 65557) &&
    v.getUint32(end, true) !== 0x06054b50
  )
    end--;
  if (
    end < 0 ||
    end < bytes.length - 65557 ||
    end + 22 + v.getUint16(end + 20, true) !== bytes.length ||
    v.getUint32(end + 4, true) !== 0
  )
    throw Error("Invalid ZIP");
  const count = v.getUint16(end + 10, true);
  let offset = v.getUint32(end + 16, true);
  if (
    count > 2000 ||
    offset + v.getUint32(end + 12, true) !== end ||
    v.getUint16(end + 8, true) !== count
  )
    throw Error("ZIP too large or unsupported");
  const result = [];
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || v.getUint32(offset, true) !== 0x02014b50)
      throw Error("Invalid ZIP");
    const length = v.getUint16(offset + 28, true),
      next =
        offset +
        46 +
        length +
        v.getUint16(offset + 30, true) +
        v.getUint16(offset + 32, true);
    if (next > end) throw Error("Invalid ZIP");
    result.push({
      name: strFromU8(bytes.subarray(offset + 46, offset + 46 + length)),
      flags: v.getUint16(offset + 8, true),
      method: v.getUint16(offset + 10, true),
      crc: v.getUint32(offset + 16, true),
      compressed: v.getUint32(offset + 20, true),
      size: v.getUint32(offset + 24, true),
      offset: v.getUint32(offset + 42, true),
    });
    offset = next;
  }
  if (offset !== end) throw Error("Invalid ZIP");
  return result;
}
function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}
async function unpack(
  bytes: Uint8Array,
  entry: ReturnType<typeof entries>[number],
) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    p = entry.offset;
  if (
    entry.flags & 1 ||
    ![0, 8].includes(entry.method) ||
    p + 30 > bytes.length ||
    v.getUint32(p, true) !== 0x04034b50
  )
    throw Error("Unsupported ZIP entry");
  const start = p + 30 + v.getUint16(p + 26, true) + v.getUint16(p + 28, true),
    end = start + entry.compressed;
  if (end > bytes.length || entry.size > limits.file)
    throw Error("Oversized ZIP entry");
  const output = new Uint8Array(entry.size);
  let written = 0;
  const accept = (chunk: Uint8Array) => {
    if (written + chunk.length > output.length)
      throw Error("ZIP size mismatch");
    output.set(chunk, written);
    written += chunk.length;
  };
  if (entry.method === 0) accept(bytes.subarray(start, end));
  else {
    const inflate = new Inflate(accept);
    for (let i = start; i < end; i += 512) {
      inflate.push(bytes.subarray(i, Math.min(i + 512, end)), i + 512 >= end);
      if ((i - start) % 32768 === 0) await pause();
    }
  }
  if (written !== entry.size || crc32(output) !== entry.crc)
    throw Error("Damaged ZIP entry");
  return output;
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
      const list = entries(bytes).filter(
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
        if (++count > limits.files || total + e.size > limits.total) {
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
        total += e.size;
        try {
          result.push(recording(label, await unpack(bytes, e)));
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
