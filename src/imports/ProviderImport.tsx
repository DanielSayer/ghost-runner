import { shouldDismissImport } from "./results";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Check, CheckCircle2, Circle } from "lucide-react-native";
import { router } from "expo-router";
import {
  ProviderError,
  providerProgress,
  type ProviderTask,
  selectedSources,
  type Activity,
  type ActivityProvider,
} from "./activityProvider";
import { readSources } from "./importFiles";
import { useImport, useLibrary } from "../library/session";
import { AutoImportSwitch } from "./sync/AutoImportSwitch";
import {
  autoImport,
  checkForRuns,
  linkImports,
  savedRuns,
  setAutoImport,
} from "./sync/service";
import { dayKey } from "./sync/sync";
import { Action, T, Row, useTheme } from "../ui/theme";

function period(offset: number) {
  const end = new Date();
  end.setDate(end.getDate() - offset * 14);
  const start = new Date(end);
  start.setDate(end.getDate() - 13);
  const label = (d: Date) =>
    d.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return {
    start: dayKey(start),
    end: dayKey(end),
    label: label(start) + " – " + label(end),
  };
}

const dayLabel = ({ date }: Activity) =>
  new Date(date + "T00:00").toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export function ProviderImport({ provider }: { provider: ActivityProvider }) {
  const c = useTheme();
  const { busy, failed, runs: library } = useLibrary();
  const { importRuns, showProgress, importProgress } = useImport();
  const [connected, setConnected] = useState(false);
  const [runs, setRuns] = useState<Activity[]>([]);
  const [selected, select] = useState<Activity[]>([]);
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<ProviderTask>("idle");
  const { connecting, message } = providerProgress(status, importProgress);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const task = useCallback(
    async (kind: ProviderTask, action: () => Promise<void>) => {
      if (lock.current) return;
      lock.current = true;
      setStatus(kind);
      setError("");
      try {
        await action();
      } catch (e) {
        setError(
          e instanceof ProviderError
            ? e.message
            : "Couldn’t connect to " +
                provider.name +
                ". Check your connection and retry.",
        );
      } finally {
        lock.current = false;
        setStatus("idle");
      }
    },
    [provider],
  );
  const browse = useCallback(
    async (offset: number) => {
      const window = period(offset);
      setRuns([]);
      setPage(offset);
      setStatus("browse");
      setRuns(await provider.list(window.start, window.end, setError));
    },
    [provider],
  );
  useEffect(() => {
    let active = true;
    void provider.connected().then(
      (value) => {
        if (active && value) {
          setConnected(true);
          void task("browse", () => browse(0));
        }
      },
      () => {
        if (active)
          setError("Couldn’t read the saved connection. Try signing in again.");
      },
    );
    return () => {
      active = false;
    };
  }, [task, browse, provider]);
  useEffect(() => {
    let active = true;
    void savedRuns(provider, runs, library).then(
      (ids) => {
        if (active) setSaved(ids);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [provider, runs, library]);
  const unsaved = runs.filter((run) => !saved.has(run.id));
  const disabled = status !== "idle" || busy || failed;
  function action(
    label: string,
    handler: () => Promise<void>,
    kind: ProviderTask = "other",
  ) {
    const primary = kind === "connect" || kind === "import";
    const loading = kind === "connect" && connecting;
    return (
      <Action
        kind={primary ? "primary" : "plain"}
        label={loading ? "Connecting to " + provider.name : label}
        text={loading ? "Connecting…" : label}
        loading={loading}
        disabled={disabled}
        press={() => void task(kind, handler)}
        style={{ opacity: disabled && !loading ? 0.55 : 1 }}
      />
    );
  }
  function connect() {
    return action(
      (connected ? "Reconnect " : "Connect ") + provider.name,
      async () => {
        if (await provider.connect()) {
          // Signing in again keeps the runner's choice.
          const auto = !connected || (await autoImport(provider));
          if (auto) await setAutoImport(provider, true);
          setConnected(true);
          select([]);
          await browse(0);
          if (auto) void checkForRuns();
        }
      },
      "connect",
    );
  }
  const quantity = selected.length;
  return (
    <View style={{ gap: 10 }}>
      {!connected && (
        <>
          {connect()}
          <T color={c.sub} size={13} style={{ textAlign: "center" }}>
            New runs then import themselves. You’ll get a notification when one
            arrives.
          </T>
        </>
      )}
      {connected && (
        <>
          <Row>
            <T weight="semi" size={17}>
              {provider.name} connected
            </T>
            {action("Disconnect", async () => {
              try {
                await setAutoImport(provider, false);
                await provider.disconnect();
              } finally {
                setConnected(await provider.connected());
                setRuns([]);
                select([]);
              }
            })}
          </Row>
          <AutoImportSwitch provider={provider} />
          <Row>
            {action("‹ Older", () => browse(page + 1))}
            <T color={c.sub} size={12} style={{ flex: 1, textAlign: "center" }}>
              {period(page).label}
            </T>
            {action(page ? "Newer ›" : "Refresh", () =>
              browse(Math.max(0, page - 1)),
            )}
          </Row>
          {status === "idle" && !error && !runs.length && (
            <T>No runs found. Try an earlier fortnight.</T>
          )}
          {unsaved.length > 1 &&
            unsaved.length < 11 &&
            action(`Select ${unsaved.length} not saved`, async () =>
              select(unsaved),
            )}
          {runs.map((run) => {
            const checked = selected.some((s) => s.id === run.id);
            const done = saved.has(run.id);
            const Icon = checked ? CheckCircle2 : done ? Check : Circle;
            return (
              <Pressable
                key={run.id}
                accessibilityRole="checkbox"
                accessibilityLabel={[
                  dayLabel(run),
                  run.description,
                  done && "Saved",
                ]
                  .filter(Boolean)
                  .join(", ")}
                accessibilityState={{ checked }}
                disabled={disabled || (!checked && quantity >= 10)}
                onPress={() =>
                  select(
                    checked
                      ? selected.filter((s) => s.id !== run.id)
                      : [...selected, run],
                  )
                }
                style={{
                  minHeight: done ? 44 : 56,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  justifyContent: "center",
                  backgroundColor: done ? undefined : c.panel,
                  borderRadius: c.radius,
                  borderColor: checked ? c.you : done ? "transparent" : c.line,
                  borderWidth: 1,
                }}
              >
                <Row style={{ gap: 10 }}>
                  <T
                    weight={done ? "body" : "semi"}
                    color={done ? c.sub : undefined}
                    size={15}
                  >
                    {dayLabel(run)}
                  </T>
                  <T
                    color={c.sub}
                    size={13}
                    style={{ flex: 1, textAlign: "right" }}
                  >
                    {run.description}
                  </T>
                  <Icon color={checked ? c.you : c.sub} size={20} />
                </Row>
              </Pressable>
            );
          })}
          {quantity > 0 && (
            <>
              <T color={c.sub} size={13}>
                {selected.map(dayLabel).join(" · ")}
              </T>
              {action(
                "Import " + quantity + (quantity === 1 ? " run" : " runs"),
                async () => {
                  const result = await importRuns(() =>
                    readSources(
                      selectedSources(provider, selected),
                      showProgress,
                    ),
                  );
                  if ("outcomes" in result && result.status !== "failed")
                    await linkImports(provider, selected, result.outcomes);
                  if (result.status === "saved") {
                    try {
                      await provider.rememberImport();
                    } catch {
                      Alert.alert(
                        "Runs saved",
                        "Could not update the last import time in Settings.",
                      );
                    }
                  }
                  if (shouldDismissImport(result.status)) router.dismissTo("/");
                },
                "import",
              )}
              {action("Clear selection", async () => select([]))}
            </>
          )}
          {unsaved.length > 0 && (
            <T color={c.sub} size={13}>
              Up to 10 runs at once, 50 downloads per 24 hours
            </T>
          )}
          {(error || connecting) && (
            <>
              {action("Retry", () => browse(page))}
              {connect()}
            </>
          )}
        </>
      )}
      {!!message && <T color={c.you}>{message}</T>}
      {!!error && <T color={c.warning}>{error}</T>}
    </View>
  );
}
