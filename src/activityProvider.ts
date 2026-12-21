import type { Source } from "./importFiles";

export type Activity = {
  id: string;
  date: string;
  description: string;
};

export interface ActivityProvider {
  name: string;
  connected(): Promise<boolean>;
  connect(): Promise<boolean>;
  disconnect(): Promise<void>;
  list(startDate: string, endDate: string): Promise<Activity[]>;
  recording(activity: Activity): Promise<Uint8Array>;
}

export function selectedSources(
  provider: ActivityProvider,
  activities: Activity[],
): Source[] {
  return activities.map((activity) => ({
    name: provider.name + " " + activity.date + ".fit",
    read: () => provider.recording(activity),
  }));
}

export class ProviderError extends Error {}
