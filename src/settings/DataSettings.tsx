import { useState, useEffect, useMemo, useRef } from "react";
import { Alert, Modal } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Picker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { Action, Card, Loading, Segmented, T, useTheme } from "../ui/theme";
import { useAppearance } from "../ui/Appearance";
import { useSession } from "../library/session";
import { ManageRun } from "../library/ManageRun";
import { date, runLabel } from "../library/runLabel";
import { clock, type Run } from "../engine/race";
import { exportRun } from "./export";
import Storage from "./storage";
import {
  type Backup,
  parseBackup,
  combine,
  values,
  fromStorage,
} from "./backup";
import { strToU8 } from "fflate";

async function share(body: string, extension: string, mimeType: string) {
  if (!(await Sharing.isAvailableAsync()))
    throw Error("File sharing is unavailable on this device.");
  const file = new File(
    Paths.cache,
    "ghost-runner-" + Date.now() + "." + extension,
  );
  try {
    file.create();
    file.write(body);
    if ((await file.text()) !== body)
      throw Error("Couldn’t verify the export.");
    await Sharing.shareAsync(file.uri, { mimeType });
  } finally {
    if (file.exists) file.delete();
  }
}
export function RunExport({ run }: { run: Run }) {
  const { prefs } = useAppearance();
  const [mode, set] = useState(prefs.share);
  const [busy, wait] = useState(false);
  const c = useTheme();
  async function send() {
    wait(true);
    try {
      const out = exportRun(run, { ...prefs, share: mode });
      await share(out.body, out.extension, out.mimeType);
    } catch (e) {
      Alert.alert(
        "Export unavailable",
        e instanceof Error ? e.message : "Try again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <Card style={{ gap: 12 }}>
      <T weight="semi" size={17}>
        Export run
      </T>
      <Segmented
        track={c.bg}
        role="radio"
        options={[
          { value: "Summary", text: "Summary" },
          { value: "Route", text: "GPX route" },
        ]}
        value={mode}
        change={set}
      />
      <T color={c.sub}>
        {mode === "Summary"
          ? "Distance, elapsed time and pace only."
          : (prefs.hide === "On"
              ? "Points within 200 m of either end removed. Remaining GPS locations are visible."
              : "Full GPS route including both endpoints.") +
            " No timestamps or sensors. For viewing only."}
      </T>
      <Action
        disabled={busy}
        label={mode === "Summary" ? "Share summary" : "Share GPX route"}
        press={() => void send()}
      />
    </Card>
  );
}
function Duplicates() {
  const { runs } = useSession();
  const [selected, pick] = useState<Run>();
  const rows = useMemo(() => {
    const sorted = [...runs].sort((a, b) => a.start - b.start);
    return sorted.filter((r, i) =>
      [sorted[i - 1], sorted[i + 1]].some(
        (other) => other && Math.abs(other.start - r.start) <= 60,
      ),
    );
  }, [runs]);
  return (
    <Card style={{ gap: 10 }}>
      <T weight="semi" size={17}>
        Possible duplicates · {rows.length}
      </T>
      <T>
        Exact recordings are combined on import. Review runs starting within a
        minute of each other before deleting either.
      </T>
      {rows.map((r, i) => (
        <Action
          key={i}
          label={runLabel(r) + " · " + date(r) + " · " + clock(r.duration)}
          press={() => pick(r)}
        />
      ))}
      {selected && <ManageRun run={selected} close={() => pick(undefined)} />}
    </Card>
  );
}
type Preview = {
  version: number;
  local: Backup;
  incoming: Backup;
  merged: Backup;
};
export function DataSettings() {
  const { busy, failed, segments, targets, runs } = useSession();
  const { saving, error, refresh } = useAppearance();
  const c = useTheme();
  const [size, measure] = useState("Measuring…");
  const [working, wait] = useState(false);
  const [preview, show] = useState<Preview>();
  const [settings, choose] = useState("Keep mine");
  const lock = useRef(false);
  const disabled =
    working ||
    busy ||
    failed ||
    saving ||
    !!error ||
    segments.writing ||
    !segments.saved ||
    targets.status !== "saved";
  useEffect(() => {
    Storage.snapshot().then(
      ({ values }) =>
        measure(
          (
            values.reduce((n, v) => n + (v ? strToU8(v).length : 0), 0) / 1024
          ).toFixed(1) + " KB",
        ),
      () => measure("Unavailable"),
    );
  }, [runs]);
  async function perform(action: () => Promise<void>) {
    if (lock.current || disabled) return;
    lock.current = true;
    wait(true);
    try {
      await action();
    } catch (e) {
      Alert.alert(
        "Data operation failed",
        e instanceof SyntaxError
          ? "Invalid backup file."
          : e instanceof Error
            ? e.message
            : "Check available storage and retry.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function backup() {
    const data = fromStorage((await Storage.snapshot()).values);
    await share(JSON.stringify(data), "json", "application/json");
  }
  async function inspect() {
    const result = await Picker.getDocumentAsync({
      type: "*/*",
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const file = new File(result.assets[0].uri);
    const raw = await file.text();
    const incoming = parseBackup(raw);
    const snap = await Storage.snapshot(),
      local = fromStorage(snap.values);
    const merged = combine(local, incoming, false);
    choose("Keep mine");
    show({ version: snap.version, incoming, local, merged });
  }
  async function restore() {
    if (!preview) return;
    const data = preview.merged;
    await Storage.install(
      preview.version,
      values(
        settings === "Keep mine"
          ? data
          : { ...data, settings: preview.incoming.settings },
      ),
    );
    refresh();
    Alert.alert("Restore complete", data.runs.length + " saved runs");
  }
  if (preview) {
    const { incoming: b, merged: m, local: l } = preview;
    const added = m.runs.length - l.runs.length;
    return (
      <Card style={{ gap: 14 }}>
        <T display size={21}>
          Review restore
        </T>
        <T>
          {added} new runs · {b.runs.length - added} already saved
        </T>
        <T>
          {m.courses.length - l.courses.length} new courses ·{" "}
          {m.segments.length - l.segments.length} new segments ·{" "}
          {Object.keys(m.plans).length - Object.keys(l.plans).length} new plans
        </T>
        <T>
          Local recordings, names, favourites, segments and plans win on
          conflicts. Replay progress resets.
        </T>
        <T weight="semi">Settings</T>
        <Segmented
          role="radio"
          track={c.bg}
          value={settings}
          change={choose}
          options={["Keep mine", "Use backup"].map((value) => ({
            value,
            text: value,
          }))}
        />
        {settings === "Use backup" && (
          <T color={c.warning}>
            Replaces all preferences. Online maps {b.settings.online} · Hide
            endpoints {b.settings.hide} · Export {b.settings.share}
          </T>
        )}
        <Action
          label="Confirm restore"
          kind="primary"
          disabled={disabled}
          press={() => void perform(restore)}
        />
        <Action
          label="Cancel"
          disabled={working}
          press={() => show(undefined)}
        />
        {working && (
          <Modal visible>
            <Loading />
          </Modal>
        )}
      </Card>
    );
  }
  return (
    <>
      <Card style={{ gap: 8 }}>
        <T color={c.sub}>Active library · {runs.length} runs</T>
        <T display size={25}>
          {size}
        </T>
        <T>Open a run summary to export text or GPX.</T>
      </Card>
      <Card style={{ gap: 12 }}>
        <T weight="bold" size={17}>
          Library backup
        </T>
        <T>
          Runs, courses, favourites, segments, plans and settings. Excludes
          COROS login and replay progress.
        </T>
        <T color={c.warning}>
          Unencrypted JSON includes full GPS locations, dates and health data,
          even with endpoints hidden. Save privately.
        </T>
        <Action
          label="Export backup"
          kind="primary"
          disabled={disabled}
          press={() => void perform(backup)}
        />
        <Action
          label="Choose backup to restore"
          disabled={disabled || !!targets.invalid.length}
          press={() => void perform(inspect)}
        />
        {disabled && (
          <T>
            {working
              ? "Working…"
              : "Waiting for saved data. Resolve any save errors first."}
          </T>
        )}
        {!!targets.invalid.length && (
          <T color={c.warning}>Repair invalid targets before restoring.</T>
        )}
      </Card>
      <Duplicates />
    </>
  );
}
