import type { Source } from "./sources";

export type ProviderTask = "idle" | "connect" | "browse" | "import" | "other";

export function providerProgress(task: ProviderTask, importProgress?: string) {
  return {
    connecting: task === "connect",
    message:
      task === "browse"
        ? "Finding runs…"
        : task === "import"
          ? importProgress || "Importing…"
          : task === "other"
            ? "Please wait…"
            : "",
  };
}

export type Activity = {
  id: string;
  date: string;
  indoor?: boolean;
  description: string;
  // Recorded bounds in seconds since 1970, when the provider lists them.
  start?: number;
  end?: number;
};

export interface ActivityProvider {
  name: string;
  lastImport(): Promise<string | null>;
  rememberImport(): Promise<void>;
  connected(): Promise<boolean>;
  connect(): Promise<boolean>;
  disconnect(): Promise<void>;
  list(
    startDate: string,
    endDate: string,
    warn?: (message: string) => void,
  ): Promise<Activity[]>;
  recording(activity: Activity): Promise<Uint8Array>;
}

export function selectedSources(
  provider: Pick<ActivityProvider, "name" | "recording">,
  activities: Activity[],
): Source[] {
  return activities.map((activity) => ({
    name: provider.name + " " + activity.date + ".fit",
    indoor: activity.indoor,
    read: () => provider.recording(activity),
  }));
}

// "reconnect" needs the runner to sign in. "recording" affects one activity.
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly kind?: "reconnect" | "recording",
    // What the service said, for the automatic import log.
    readonly detail?: string,
  ) {
    super(message);
  }
}
