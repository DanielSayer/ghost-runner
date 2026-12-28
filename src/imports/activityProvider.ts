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

export class ProviderError extends Error {}
