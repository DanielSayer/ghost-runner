import { useState, useEffect, useMemo, useRef } from "react";
import { Alert, Modal, Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Picker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { Action, Card, Loading, Segmented, T, useTheme } from "../ui/theme";
import { useAppearance, useUnits } from "../ui/Appearance";
import {
  useLibrary,
  useSessionSegments,
  useSessionTargets,
} from "../library/session";
import { router } from "expo-router";
import { hasRoute, identity } from "../engine/recording";
import { runLabels } from "../library/runLabel";
import { clock } from "../engine/clock";
import { type Run } from "../engine/recording";
import { exportRun } from "./export";
import Storage from "../storage/storage";
import { backupWorkflow, type RestorePreview } from "./backupWorkflow";

const libraryBackup = backupWorkflow(Storage);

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
  const [selection, set] = useState(prefs.share);
  const mode = hasRoute(run) ? selection : "Summary";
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
      {hasRoute(run) && (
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
      )}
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
  const { runs } = useLibrary();
  const u = useUnits();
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
        Different exports of one recording are combined on import. Review runs
        starting within a minute of each other. Open a summary, then use Manage
        to delete a duplicate.
      </T>
      {rows.map((r, i) => {
        const { title, subtitle } = runLabels(r);
        return (
          <Action
            key={i}
            label={[
              title,
              subtitle,
              new Date(r.start * 1000).toLocaleTimeString("en-AU"),
              u.distance(r.distance),
              clock(r.duration),
            ]
              .filter(Boolean)
              .join(" · ")}
            press={() =>
              router.push({ pathname: "/summary", params: { id: identity(r) } })
            }
          />
        );
      })}
    </Card>
  );
}
export function DataSettings() {
  const { busy, failed, runs, gear } = useLibrary();
  const segments = useSessionSegments();
  const targets = useSessionTargets();
  const { saving, error, refresh } = useAppearance();
  const c = useTheme();
  const [size, measure] = useState("Measuring…");
  const [working, wait] = useState(false);
  const [preview, show] = useState<RestorePreview>();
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
    libraryBackup.sizeKB().then(
      (kb) => measure(kb.toFixed(1) + " KB"),
      () => measure("Unavailable"),
    );
  }, [runs, gear]);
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
    const body = await libraryBackup.export(
      targets.invalid.length ? targets.plans : undefined,
    );
    await share(body, "json", "application/json");
  }
  async function inspect() {
    const result = await Picker.getDocumentAsync({
      type: "*/*",
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const file = new File(result.assets[0].uri);
    let raw: string;
    try {
      if (file.size > 64 * 1024 * 1024)
        throw Error("Backup exceeds the 64 MB import limit.");
      raw = await file.text();
    } finally {
      if (
        Platform.OS !== "web" &&
        file.uri.startsWith(Paths.cache.uri.replace(/\/?$/, "/")) &&
        file.exists
      )
        file.delete();
    }
    const next = await libraryBackup.preview(raw);
    choose("Keep mine");
    show(next);
  }
  async function restore(next: RestorePreview) {
    const savedRuns = await next.confirm(settings === "Use backup");
    refresh();
    Alert.alert("Restore complete", savedRuns + " saved runs");
  }
  if (preview) {
    return (
      <Card style={{ gap: 14 }}>
        <T display size={21}>
          Review restore
        </T>
        <T>
          {preview.newRuns} new runs · {preview.alreadySaved} already saved
        </T>
        <T>
          {preview.newCourses} new courses · {preview.newSegments} new segments
          · {preview.newPlans} new plans
        </T>
        <T>
          {preview.newShoes} new pairs · {preview.newAssignments} new shoe
          assignments
        </T>
        <T>
          Local recordings, shoes, names, favourites, segments and plans win on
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
            Replaces all preferences. Online maps {preview.settings.online} ·
            Hide endpoints {preview.settings.hide} · Export{" "}
            {preview.settings.share}
          </T>
        )}
        <Action
          label="Confirm restore"
          kind="primary"
          disabled={disabled}
          press={() => void perform(() => restore(preview))}
        />
        <Action
          label="Cancel"
          disabled={working}
          press={() => show(undefined)}
        />
        {working && (
          <Modal visible animationType="fade">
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
          Runs, shoes, courses, favourites, segments, plans and settings.
          Excludes COROS login and replay progress.
        </T>
        <T color={c.warning}>
          Unencrypted JSON includes notes, effort, full GPS locations, dates and
          health data, even with endpoints hidden. Save privately.
        </T>
        <Action
          label={
            targets.invalid.length
              ? "Export without invalid plans"
              : "Export backup"
          }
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
          <T color={c.warning}>
            Backup excludes {targets.invalid.length} invalid plans. Repair them
            before restoring.
          </T>
        )}
      </Card>
      <Duplicates />
    </>
  );
}
