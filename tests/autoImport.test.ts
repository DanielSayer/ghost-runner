import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder } from "@garmin/fitsdk";
import { ProviderError, type Activity } from "../src/imports/activityProvider";
import { announcedRuns, importedRuns } from "../src/imports/results";
import { syncLedger } from "../src/imports/sync/ledger";
import { checkLog, logText, reason } from "../src/imports/sync/log";
import { importNotice } from "../src/imports/sync/notice";
import { single } from "../src/imports/sync/single";
import { savedActivity, syncRuns } from "../src/imports/sync/sync";
import { createLibraryStore } from "../src/library/libraryStore";
import { libraryStorage } from "../src/library/storage";
import { defaults } from "../src/settings/preferences";
import { identity } from "../src/engine/recording";

const now = new Date(2026, 5, 20, 12);
const hour = 3600;
const noon = now.getTime() / 1000;

function activity(id: string, start: number): Activity {
  return {
    id,
    date: "2026-06-20",
    description: "Run",
    start,
    end: start + 495,
  };
}
function recording({ start }: Activity) {
  const encoder = new Encoder();
  for (let i = 0; i < 100; i++) {
    const record = {
      mesgNum: 20,
      timestamp: new Date((start! + i * 5) * 1000),
      positionLat: 0,
      positionLong: i * 1500,
    };
    encoder.writeMesg(record);
  }
  return encoder.close();
}

async function fixture(listed: Activity[]) {
  const values = new Map<string, string>();
  const disk = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => void values.set(key, value),
  };
  const store = createLibraryStore(
    libraryStorage({
      ...disk,
      async saveLibrary(runs, courses) {
        values.set("ghost-runs-v1", runs);
        values.set("ghost-courses-v1", courses);
      },
    }),
    async () => [],
  );
  await store.load();
  const ledger = syncLedger(disk, "COROS");
  await ledger.update(() => ({ auto: true, since: noon - 12 * hour }));
  const downloaded: string[] = [];
  const provider = {
    name: "COROS",
    list: async () => listed,
    async recording(item: Activity): Promise<Uint8Array> {
      downloaded.push(item.id);
      return recording(item);
    },
  };
  return {
    store,
    ledger,
    downloaded,
    provider,
    sync: () => syncRuns({ provider, store, ledger, now }),
  };
}

test("a new run imports once and stays deleted after the runner removes it", async () => {
  const f = await fixture([
    activity("100:2", noon - hour),
    activity("100:1", noon - 24 * hour),
  ]);
  const { imported, error } = await f.sync();
  assert.equal(error, undefined);
  assert.equal(imported.length, 1);
  // Runs from before automatic imports began are left to the list.
  assert.deepEqual(f.downloaded, ["100:2"]);
  assert.equal((await f.sync()).imported.length, 0);
  await f.store.editRun({
    action: "delete",
    run: f.store.snapshot().library.runs[0],
  });
  assert.equal((await f.sync()).imported.length, 0);
  assert.deepEqual(f.downloaded, ["100:2"]);
  assert.equal(f.store.snapshot().library.runs.length, 0);
});

test("a run already saved from a file is recognised without a download", async () => {
  const item = activity("100:1", noon - hour);
  const f = await fixture([item]);
  const { readSources } = await import("../src/imports/importFiles");
  await f.store.importRuns(() =>
    readSources([{ name: "run.fit", read: async () => recording(item) }]),
  );
  assert.deepEqual(await f.sync(), {
    imported: [],
    waiting: 0,
    error: undefined,
  });
  assert.deepEqual(f.downloaded, []);
  const { runs } = f.store.snapshot().library;
  assert.equal((await f.ledger.read()).seen["100:1"], identity(runs[0]));
  assert.equal(savedActivity(item, runs, {}), runs[0]);
  // A partner who started with you but finished later is someone else's run.
  const other = { ...item, id: "100:9", end: item.end! + 60 };
  assert.equal(savedActivity(other, runs, {}), undefined);
});

test("a failed save reports the storage error", async () => {
  const f = await fixture([activity("100:1", noon - hour)]);
  const { error } = await syncRuns({
    ...f,
    now,
    store: {
      ...f.store,
      importRuns: async () => ({
        status: "failed",
        step: "save",
        outcomes: [],
        error: Error("Row too big"),
      }),
    },
  });
  assert.equal(reason(error), "Couldn’t save: failed at save · Row too big");
});

test("a recording that isn't ready is retried with longer waits until it imports", async () => {
  const f = await fixture([
    activity("100:1", noon - 2 * hour),
    activity("100:2", noon - hour),
  ]);
  const good = f.provider.recording;
  f.provider.recording = async (item) => {
    if (item.id === "100:2") return good(item);
    f.downloaded.push(item.id);
    throw new ProviderError("Not ready", "recording");
  };
  const at = (hours: number, notes: string[] = []) =>
    syncRuns({
      ...f,
      now: new Date(now.getTime() + hours * hour * 1000),
      note: (text) => notes.push(text),
    });
  const tries = () => f.downloaded.filter((id) => id === "100:1").length;
  const notes: string[] = [];
  const early = await at(0, notes);
  assert.equal(early.imported.length, 1);
  assert.equal(early.waiting, 1);
  assert.ok(notes.includes("2026-06-20: Not ready"));
  await at(0.1);
  assert.equal(tries(), 1);
  // Checking by hand skips the wait.
  await syncRuns({ ...f, now, force: true });
  assert.equal(tries(), 2);
  // Four days of checks every 15 minutes stay far below 50 downloads a day.
  for (let h = 0.25; h < 24; h += 0.25) await at(h);
  assert.ok(tries() > 5 && tries() < 20, String(tries()));
  for (let h = 24; h < 96; h += 0.25) await at(h);
  assert.ok(tries() < 30, String(tries()));
  f.provider.recording = good;
  assert.equal((await at(110)).imported.length, 1);
});

test("a run an earlier version gave up on is tried again", async () => {
  const f = await fixture([activity("100:1", noon - hour)]);
  await f.ledger.update(() => ({ seen: { "100:1": 3 } }));
  assert.equal((await f.sync()).imported.length, 1);
});

test("a stuck or failed check doesn't block the next one", async () => {
  let time = 0;
  const results: ((ok: boolean) => void)[] = [];
  const run = single<string>(
    () => new Promise((resolve) => results.push(resolve)),
    () => time,
  );
  const first = run("background");
  const joined = run("opened");
  assert.equal(results.length, 1);
  results[0](false);
  assert.equal(await first, false);
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(results.length, 2);
  time = 5 * 60_000;
  const after = run("opened");
  assert.equal(results.length, 3);
  results[2](true);
  assert.equal(await after, true);
  results[1](true);
  assert.equal(await joined, true);
});

test("the log keeps unfinished checks and leaves out links", async () => {
  let value: string | null = null;
  const log = checkLog({
    getItem: async () => value,
    setItem: async (_, next) => void (value = next),
  });
  await log.save({ at: 1000, from: "background", notes: [] });
  await log.save({ at: 2000, from: "opened", notes: [] });
  const why = reason(
    new ProviderError("No file", "recording", "See https://a.example/x?key=1"),
  );
  await log.save({
    at: 2000,
    from: "opened",
    took: 1500,
    ok: false,
    notes: [why],
  });
  const text = logText(await log.read(), ["Ghost Runner"]);
  assert.match(text, /opened · failed in 1\.5 s\n  No file · See \[link\]/);
  assert.match(text, /background · didn’t finish/);
  assert.equal(text.match(/opened/g)?.length, 1);
  for (let i = 0; i < 60; i++)
    await log.save({ at: 3000 + i, from: "opened", notes: [] });
  assert.equal((await log.read()).length, 40);
});

test("a dropped connection keeps finished downloads and retries the rest", async () => {
  const f = await fixture([
    activity("100:1", noon - 2 * hour),
    activity("100:2", noon - hour),
  ]);
  const good = f.provider.recording;
  f.provider.recording = async (item) => {
    if (item.id === "100:1") return good(item);
    throw new ProviderError("Reconnect", "reconnect");
  };
  const result = await f.sync();
  assert.equal(result.imported.length, 1);
  assert.ok(result.error instanceof ProviderError);
  f.provider.recording = good;
  assert.equal((await f.sync()).imported.length, 1);
  f.provider.list = async () => {
    throw new ProviderError("Reconnect", "reconnect");
  };
  assert.ok((await f.sync()).error instanceof ProviderError);
});

test("an import in progress leaves the run for the next check", async () => {
  const f = await fixture([activity("100:1", noon - hour)]);
  let finish = () => {};
  const open = f.store.importRuns(
    () => new Promise((resolve) => (finish = () => resolve([]))),
  );
  const blocked = await f.sync();
  assert.equal(blocked.imported.length, 0);
  assert.match(String(blocked.error), /busy/);
  finish();
  await open;
  assert.equal((await f.sync()).imported.length, 1);
});

test("ledger changes queue and damaged data starts again", async () => {
  let value: string | null = "{broken";
  const ledger = syncLedger(
    {
      getItem: async () => value,
      setItem: async (_, next) => void (value = next),
    },
    "COROS",
  );
  assert.equal((await ledger.read()).auto, false);
  await Promise.all([
    ledger.update(() => ({ auto: true, since: 5 })),
    ledger.update(({ seen }) => ({ seen: { ...seen, a: "run" } })),
    ledger.update(({ seen }) => ({ seen: { ...seen, b: 1 } })),
  ]);
  assert.deepEqual(await ledger.read(), {
    auto: true,
    since: 5,
    seen: { a: "run", b: 1 },
    alerted: false,
  });
});

test("the notification shows totals in the runner's units without a name or place", async () => {
  const f = await fixture([activity("100:1", noon - hour)]);
  const [run] = (await f.sync()).imported;
  const notice = importNotice([{ ...run, name: "Home loop" }], {
    ...defaults,
    distance: "mi",
  });
  assert.equal(notice.title, "Run imported");
  assert.match(notice.body, /^[\d.]+ mi in 8:15 · [\d:]+ \/km$/);
  assert.equal(notice.id, identity(run));
});

test("a notification opens the results for every run it announced", async () => {
  const f = await fixture([
    activity("100:1", noon - 3 * hour),
    activity("100:2", noon - hour),
  ]);
  const { imported } = await f.sync();
  const { id } = importNotice(imported, defaults);
  const { runs, groups } = f.store.snapshot().library;
  const pages = (from: typeof runs) =>
    importedRuns(groups, announcedRuns(id), from).map((page) => page.run);
  assert.deepEqual(pages(runs), [imported[1], imported[0]]);
  // A run deleted since then is left out.
  assert.deepEqual(pages([imported[0]]), [imported[0]]);
});
