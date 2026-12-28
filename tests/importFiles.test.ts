import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { zipEntries } from "../src/imports/zip";
import { limits } from "../src/imports/sources";
import { readSources, importSummary } from "../src/imports/importFiles";
import { batch, importComparison } from "../src/library/catalog";
import { importedRuns } from "../src/imports/results";
import {
  receiveDocument,
  takeDocuments,
  hasDocuments,
} from "../src/imports/incoming";
import { redirectSystemPath } from "../src/app/+native-intent";

const activity = (start = 0) =>
  strToU8(
    `<gpx><trk><trkseg>${[0, 1, 2].map((i) => `<trkpt lat="-27" lon="${153 + i / 1000}"><time>${new Date(1700000000000 + start + i * 30000).toISOString()}</time></trkpt>`).join("")}</trkseg></trk></gpx>`,
  );
const source = (name: string, data: Uint8Array) => ({
  name,
  size: data.length,
  read: async () => data,
});
test("phone picker and ZIP share parsing retain partial successes and skip duplicates", async () => {
  const data = zipSync({
    "history/run.gpx": activity(),
    "copy.gpx": activity(),
    "bad.fit": strToU8("broken"),
    "README.txt": strToU8("hello"),
    "__MACOSX/._run.gpx": activity(),
    "empty/": new Uint8Array(),
  });
  const messages: string[] = [];
  const files = await readSources(
    [source("history.zip", data), source("later.GPX", activity(86400000))],
    (message) => messages.push(message),
  );
  const result = batch([], files);
  assert.deepEqual(
    result.outcomes.map((o) => o.status),
    ["Imported", "Already saved", "Failed", "Failed", "Imported"],
  );
  assert.equal(result.runs.length, 2);
  const pages = importedRuns(
    [{ name: "Loop", runs: [...result.runs].reverse() }],
    result.outcomes,
  );
  assert.deepEqual(
    pages.map((p) => p.run.name),
    ["later", "history/run"],
  );
  assert.ok(pages.every((p) => !p.updated));
  const unrelated = {
    runs: result.runs.map((r) => ({ ...r, start: r.start + 123 })),
  };
  const imported = { runs: result.runs };
  assert.equal(
    importComparison([unrelated, imported], result.outcomes),
    imported,
  );
  assert.equal(importComparison([unrelated], result.outcomes), undefined);
  assert.equal(
    importSummary(result.outcomes),
    "2 imported · 1 already saved · 2 failed",
  );
  assert.deepEqual(messages, [
    "Reading history.zip",
    "Reading 1 of 4 in history.zip",
    "Reading 2 of 4 in history.zip",
    "Reading 3 of 4 in history.zip",
    "Reading 4 of 4 in history.zip",
    "Reading later.GPX",
  ]);
  assert.deepEqual(files[2], {
    name: "history.zip / bad.fit",
    error:
      "Invalid or incomplete FIT file. Export the original activity again.",
  });
});

test("import pages distinguish refreshed recordings from new runs across courses", async () => {
  const files = await readSources([
    source("older.gpx", activity()),
    source("newer.gpx", activity(86400000)),
  ]);
  const { runs, outcomes } = batch([], files);
  const courses = runs
    .map((run) => ({ name: run.name, runs: [run] }))
    .reverse();
  const refreshed = outcomes.map((o) => ({
    ...o,
    status: "Refreshed" as const,
  }));
  const pages = importedRuns(courses, [outcomes[0], ...refreshed]);
  assert.deepEqual(
    pages.map((p) => [p.course?.name, p.updated]),
    [
      ["newer", true],
      ["older", false],
    ],
  );
  assert.deepEqual(importedRuns(courses, batch(runs, files).outcomes), []);
  assert.deepEqual(
    importedRuns(
      courses,
      outcomes.map((o) => ({ ...o, status: "Failed" })),
    ),
    [],
  );
  assert.deepEqual(importedRuns([], outcomes), []);
});
test("oversize input is refused before reading, and failures do not drop the next activity", async () => {
  let read = false;
  const result = await readSources([
    {
      name: "big.zip",
      size: limits.archive + 1,
      read: async () => {
        read = true;
        return new Uint8Array();
      },
    },
    source("good.gpx", activity()),
    source("run.tcx", strToU8("bad")),
  ]);
  assert.equal(read, false);
  assert.ok("error" in result[0]);
  assert.ok("run" in result[1]);
  assert.match("error" in result[2] ? result[2].error : "", /Export as FIT/);
});
test("stored and deflated ZIPs import GPX entries and reject nested archives", async () => {
  for (const level of [0, 6] as const) {
    const result = await readSources([
      source(
        "runs.zip",
        zipSync(
          { "folder/run.gpx": activity(), "inner.zip": new Uint8Array([1]) },
          { level },
        ),
      ),
    ]);
    assert.ok("run" in result[0]);
    assert.match("error" in result[1] ? result[1].error : "", /Nested ZIP/);
  }
});
test("corrupt, truncated and empty archives return actionable failures", async () => {
  const zip = zipSync({ "run.gpx": activity() });
  for (const [data, advice] of [
    [zip.subarray(0, zip.length - 1), /Unzip it in Files/],
    [new Uint8Array([1, 2, 3]), /Unzip it in Files/],
    [zipSync({}), /No activity files in this ZIP/],
  ] as const) {
    const [result] = await readSources([source("bad.zip", data)]);
    assert.ok("error" in result);
    assert.match(result.error, advice);
  }
});

// zipSync writes a 22-byte end record without a comment.
function firstDirectoryEntry(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const offset = view.getUint32(data.length - 22 + 16, true);
  assert.equal(view.getUint32(offset, true), 0x02014b50);
  return new DataView(data.buffer, data.byteOffset + offset);
}

test("a deflated entry exceeding its declared size is rejected and good entries survive", async () => {
  const data = zipSync({
    "bad.gpx": activity(),
    "good.gpx": activity(86400000),
  });
  firstDirectoryEntry(data).setUint32(24, 1, true);
  await assert.rejects(zipEntries(data)[0].read(), /ZIP size mismatch/);
  const result = await readSources([source("history.zip", data)]);
  assert.ok("error" in result[0]);
  assert.ok("run" in result[1]);
});
test("entry checksum corruption is isolated", async () => {
  const data = zipSync(
    { "bad.gpx": activity(), "good.gpx": activity(86400000) },
    { level: 0 },
  );
  const directory = firstDirectoryEntry(data);
  directory.setUint32(16, directory.getUint32(16, true) ^ 1, true);
  await assert.rejects(zipEntries(data)[0].read(), /Damaged ZIP entry/);
  const result = await readSources([source("history.zip", data)]);
  assert.ok("error" in result[0]);
  assert.match(result[0].error, /Damaged, encrypted or unsupported ZIP entry/);
  assert.ok("run" in result[1]);
});
test("file count is bounded and excess entries are reported", async () => {
  const data = zipSync(
    Object.fromEntries(
      Array.from({ length: limits.files + 1 }, (_, i) => [
        `${i}.gpx`,
        activity(i * 86400000),
      ]),
    ),
  );
  const result = await readSources([source("history.zip", data)]);
  assert.equal(result.filter((f) => "run" in f).length, limits.files);
  const last = result.at(-1);
  assert.ok(last && "error" in last);
  assert.match(last.error, /limit reached/);
});
test("cold document entry waits in queue, warm entries consume once, remote links never enter", () => {
  takeDocuments();
  assert.equal(receiveDocument("https://example.com/run.fit"), false);
  assert.equal(receiveDocument("file:///run.fit"), true);
  assert.ok(hasDocuments());
  assert.deepEqual(takeDocuments(), ["file:///run.fit"]);
  assert.deepEqual(takeDocuments(), []);
  receiveDocument("content://files/run.gpx");
  assert.deepEqual(takeDocuments(), ["content://files/run.gpx"]);
  assert.equal(hasDocuments(), false);
});
test("Router handles cold and warm document/share entry without swallowing normal navigation", () => {
  takeDocuments();
  for (const initial of [true, false]) {
    assert.equal(
      redirectSystemPath({ path: "file:///activity.fit", initial }),
      "/",
    );
    assert.deepEqual(takeDocuments(), ["file:///activity.fit"]);
    assert.equal(
      redirectSystemPath({ path: "ghost-runner://expo-sharing", initial }),
      "/",
    );
    assert.deepEqual(takeDocuments(), []);
    assert.equal(redirectSystemPath({ path: "/course", initial }), "/course");
  }
});

test("an oversized ZIP entry cannot block later recordings", async () => {
  const zip = zipSync({
    "huge.fit": new Uint8Array(),
    "later.gpx": activity(),
  });
  // Declare the expanded size without allocating or decompressing it.
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const directory = view.getUint32(zip.length - 6, true);
  view.setUint32(directory + 24, limits.total + 1, true);
  const files = await readSources([source("runs.zip", zip)]);
  assert.deepEqual(
    batch([], files).outcomes.map((o) => o.status),
    ["Failed", "Imported"],
  );
  assert.ok("error" in files[0] && files[0].error.includes("8 MB"));
});
