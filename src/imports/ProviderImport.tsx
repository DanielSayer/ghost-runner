import { shouldDismissImport } from "./results";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { CheckCircle2, Circle } from "lucide-react-native";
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
import { Action, T, Row, useTheme } from "../ui/theme";

function period(offset: number) {
  const end = new Date();
  end.setDate(end.getDate() - offset * 14);
  const start = new Date(end);
  start.setDate(end.getDate() - 13);
  const key = (d: Date) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("");
  const label = (d: Date) =>
    d.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return {
    start: key(start),
    end: key(end),
    label: label(start) + " – " + label(end),
  };
}

export function ProviderImport({ provider }: { provider: ActivityProvider }) {
  const c = useTheme();
  const { busy, failed } = useLibrary();
  const { importRuns, showProgress, importProgress } = useImport();
  const [connected, setConnected] = useState(false);
  const [runs, setRuns] = useState<Activity[]>([]);
  const [selected, select] = useState<Activity[]>([]);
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
          setConnected(true);
          select([]);
          await browse(0);
        }
      },
      "connect",
    );
  }
  const quantity = selected.length;
  return (
    <View style={{ gap: 10 }}>
      {!connected && connect()}
      {connected && (
        <>
          <Row>
            <T weight="semi" size={17}>
              {provider.name} connected
            </T>
            {action("Disconnect", async () => {
              try {
                await provider.disconnect();
              } finally {
                setConnected(await provider.connected());
                setRuns([]);
                select([]);
              }
            })}
          </Row>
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
          {runs.map((run) => {
            const checked = selected.some((s) => s.id === run.id);
            const Icon = checked ? CheckCircle2 : Circle;
            return (
              <Pressable
                key={run.id}
                accessibilityRole="checkbox"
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
                  padding: 14,
                  backgroundColor: c.panel,
                  borderRadius: c.radius,
                  borderColor: checked ? c.you : c.line,
                  borderWidth: 1,
                }}
              >
                <Row>
                  <View style={{ gap: 4, flex: 1 }}>
                    <T weight="semi" size={16}>
                      {run.date}
                    </T>
                    <T color={c.sub} size={13}>
                      {run.description}
                    </T>
                  </View>
                  <Icon color={checked ? c.you : c.sub} size={22} />
                </Row>
              </Pressable>
            );
          })}
          {quantity > 0 && (
            <>
              <T color={c.sub} size={13}>
                {selected.map((r) => r.date).join(", ")}
              </T>
              {action(
                "Import " + quantity + (quantity === 1 ? " run" : " runs"),
                async () => {
                  const saved = await importRuns(() =>
                    readSources(
                      selectedSources(provider, selected),
                      showProgress,
                    ),
                  );
                  if (saved.status === "saved") {
                    try {
                      await provider.rememberImport();
                    } catch {
                      Alert.alert(
                        "Runs saved",
                        "Could not update the last import time in Settings.",
                      );
                    }
                  }
                  if (shouldDismissImport(saved.status)) router.dismissTo("/");
                },
                "import",
              )}
              {action("Clear selection", async () => select([]))}
            </>
          )}
          <T color={c.sub} size={13}>
            Up to 10 runs at once, 50 downloads per 24 hours
          </T>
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
