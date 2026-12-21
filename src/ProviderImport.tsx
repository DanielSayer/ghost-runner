import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { CheckCircle2, Circle } from "lucide-react-native";
import { router } from "expo-router";
import {
  ProviderError,
  selectedSources,
  type Activity,
  type ActivityProvider,
} from "./activityProvider";
import { readSources } from "./importFiles";
import { useSession } from "./session";
import { Button, T, Row, useTheme } from "./theme";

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
  const { busy, failed, update, showProgress, importProgress } = useSession();
  const [connected, setConnected] = useState(false);
  const [runs, setRuns] = useState<Activity[]>([]);
  const [selected, select] = useState<Activity[]>([]);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const task = useCallback(
    async (label: string, action: () => Promise<void>) => {
      if (lock.current) return;
      lock.current = true;
      setStatus(label);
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
        setStatus("");
      }
    },
    [provider],
  );
  const browse = useCallback(
    async (offset: number) => {
      const window = period(offset);
      setRuns([]);
      setPage(offset);
      setStatus("Finding runs…");
      setRuns(await provider.list(window.start, window.end));
    },
    [provider],
  );
  useEffect(() => {
    let active = true;
    void provider.connected().then(
      (value) => {
        if (active && value) {
          setConnected(true);
          void task("Finding runs…", () => browse(0));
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
  const disabled = !!status || busy || failed;
  function action(
    label: string,
    handler: () => Promise<void>,
    primary = false,
  ) {
    return (
      <Button
        label={label}
        press={() => {
          if (!disabled) void task("Please wait…", handler);
        }}
        style={{
          opacity: disabled ? 0.55 : 1,
          backgroundColor: primary ? c.you : "transparent",
          minHeight: primary ? 52 : 44,
          borderRadius: 16,
          paddingHorizontal: 8,
        }}
      >
        <T color={primary ? c.onAccent : c.you}>{label}</T>
      </Button>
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
      true,
    );
  }
  const quantity = selected.length;
  return (
    <View style={{ gap: 10 }}>
      {!connected && (
        <>
          <T color={c.sub} style={{ lineHeight: 21 }}>
            Sign in to see recent outdoor, trail and track runs. Choose which
            recordings to save on this phone.
          </T>
          {connect()}
        </>
      )}
      {connected && (
        <>
          <Row>
            <T size={17}>{provider.name} connected</T>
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
          {!status && !error && !runs.length && (
            <T>
              No outdoor runs here. Try an earlier fortnight or sync your watch.
            </T>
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
                  borderRadius: 14,
                  borderColor: checked ? c.you : c.line,
                  borderWidth: 1,
                }}
              >
                <Row>
                  <View style={{ gap: 4, flex: 1 }}>
                    <T size={16}>{run.date}</T>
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
                {selected.map((r) => r.date).join(" · ")}
              </T>
              {action(
                "Import " + quantity + (quantity === 1 ? " run" : " runs"),
                async () => {
                  setStatus("Importing…");
                  await update(undefined, () =>
                    readSources(
                      selectedSources(provider, selected),
                      showProgress,
                    ),
                  );
                  router.dismissTo("/");
                },
                true,
              )}
              {action("Clear selection", async () => select([]))}
            </>
          )}
          <T color={c.sub} size={13}>
            Choose up to 10 runs across dates. Try two on the same route. COROS
            allows 50 downloads per 24 hours, including repeat imports.
          </T>
          {error && (
            <>
              {action("Retry", () => browse(page))}
              {connect()}
            </>
          )}
        </>
      )}
      {!!status && <T color={c.you}>{importProgress || status}</T>}
      {!!error && <T color={c.warning}>{error}</T>}
    </View>
  );
}
