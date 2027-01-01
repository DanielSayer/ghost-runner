import Storage from "@react-native-async-storage/async-storage";
import type { Run } from "../../engine/recording";
import { installed } from "../../installed";
import { loadedLibrary } from "../../library/shared";
import { defaults, savedPreferences } from "../../settings/preferences";
import { keys } from "../../storage/banks";
import banks from "../../storage/storage";
import {
  ProviderError,
  type Activity,
  type ActivityProvider,
} from "../activityProvider";
import { corosProvider } from "../coros/corosAuth";
import type { Outcome } from "../results";
import { syncLedger } from "./ledger";
import { importNotice } from "./notice";
import { savedActivity, syncRuns } from "./sync";

export const taskName = "ghost-auto-import";
const channelId = "runs";
// Android's shortest allowed interval. The system may wait longer.
const minimumInterval = 15;

// Add a provider here to include it in automatic imports.
const providers = [corosProvider];

const ledgers = new Map<string, ReturnType<typeof syncLedger>>();
function ledgerFor({ name }: Pick<ActivityProvider, "name">) {
  let ledger = ledgers.get(name);
  if (!ledger) ledgers.set(name, (ledger = syncLedger(Storage, name)));
  return ledger;
}

export async function autoImport(provider: ActivityProvider) {
  return (await ledgerFor(provider).read()).auto;
}

// Scheduling again keeps an existing job, so this is safe on every launch.
async function schedule() {
  const { registerTaskAsync, unregisterTaskAsync } =
    await import("expo-background-task");
  const { isTaskRegisteredAsync } = await import("expo-task-manager");
  const on = await Promise.all(providers.map((create) => autoImport(create())));
  const registered = await isTaskRegisteredAsync(taskName);
  if (on.includes(true)) await registerTaskAsync(taskName, { minimumInterval });
  else if (registered) await unregisterTaskAsync(taskName);
}

export async function setAutoImport(provider: ActivityProvider, auto: boolean) {
  // Include a run finished just before connecting, but leave history to the
  // list. Downloading it all would use up the daily limit.
  const today = new Date().setHours(0, 0, 0, 0) / 1000;
  // Signing in again resumes from the original start and catches up.
  await ledgerFor(provider).update((ledger) => ({
    auto,
    alerted: false,
    since: auto && !ledger.auto ? today : ledger.since,
  }));
  // Opening the app still checks for runs if either step is unavailable.
  await schedule().catch(() => {});
  if (auto) await requestNotifications().catch(() => {});
}

async function requestNotifications() {
  const Notifications = await import("expo-notifications");
  // Android only shows the permission prompt once a channel exists.
  await Notifications.setNotificationChannelAsync(channelId, {
    name: "Imported runs",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  await Notifications.requestPermissionsAsync();
}

export async function notificationsAllowed() {
  const { getPermissionsAsync } = await import("expo-notifications");
  return (await getPermissionsAsync()).granted;
}

async function notify(content: {
  title: string;
  body: string;
  data: { path: string; id?: string };
}) {
  const { scheduleNotificationAsync } = await import("expo-notifications");
  await scheduleNotificationAsync({ content, trigger: { channelId } });
}

async function check(provider: ActivityProvider) {
  const ledger = ledgerFor(provider);
  if (!(await ledger.read()).auto || !(await provider.connected())) return true;
  const store = await loadedLibrary();
  if (!store) return false;
  const { imported, error } = await syncRuns({ provider, store, ledger });
  if (imported.length) {
    await provider.rememberImport().catch(() => {});
    const raw = await banks.getItem(keys.preferences).catch(() => null);
    const { id, ...text } = importNotice(
      imported,
      raw === null ? defaults : savedPreferences(raw),
    );
    await notify({ ...text, data: { path: id ? "/summary" : "/runs", id } });
  }
  const { auto, alerted } = await ledger.read();
  if (error instanceof ProviderError && error.kind === "reconnect") {
    // Say so once. Otherwise runs would silently stop arriving.
    if (auto && !alerted) {
      await ledger.update(() => ({ alerted: true }));
      await notify({
        title: `Reconnect ${provider.name}`,
        body: "Sign in again to keep importing new runs.",
        data: { path: "/import" },
      });
    }
  } else if (!error && alerted) await ledger.update(() => ({ alerted: false }));
  return !error;
}

let running: Promise<boolean> | undefined;
/** False when a check could not finish. The next one picks up what it missed. */
export function checkForRuns() {
  return (running ??= (async () => {
    let complete = true;
    for (const create of providers)
      complete = (await check(create()).catch(() => false)) && complete;
    return complete;
  })().finally(() => {
    running = undefined;
  }));
}

export async function savedRuns(
  provider: ActivityProvider,
  activities: Activity[],
  runs: Run[],
) {
  const { seen } = await ledgerFor(provider).read();
  return new Set(
    activities.filter((a) => savedActivity(a, runs, seen)).map((a) => a.id),
  );
}

// A chosen activity reads as one FIT, so outcomes follow the selection order.
export async function linkImports(
  provider: ActivityProvider,
  activities: Activity[],
  outcomes: Outcome[],
) {
  const marks = Object.fromEntries(
    activities.flatMap(({ id }, i) => {
      const runId = outcomes[i]?.runId;
      return runId ? [[id, runId]] : [];
    }),
  );
  await ledgerFor(provider)
    .update(({ seen }) => ({ seen: { ...seen, ...marks } }))
    .catch(() => {});
}

export async function startAutoImport(
  open: (path: string, id?: string) => void,
) {
  if (!installed) return () => {};
  const Notifications = await import("expo-notifications");
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  function respond(
    response: ReturnType<typeof Notifications.getLastNotificationResponse>,
  ) {
    const data = response?.notification.request.content.data;
    if (typeof data?.path !== "string") return;
    Notifications.clearLastNotificationResponse();
    open(data.path, typeof data.id === "string" ? data.id : undefined);
  }
  respond(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(respond);
  void schedule().catch(() => {});
  return () => sub.remove();
}
