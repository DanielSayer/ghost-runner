import { Inflate, strFromU8 } from "fflate";
import { limits, pause } from "./sources";

export function zipEntries(bytes: Uint8Array) {
  return entries(bytes).map((entry) => ({
    name: entry.name,
    size: entry.size,
    read: () => unpack(bytes, entry),
  }));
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
