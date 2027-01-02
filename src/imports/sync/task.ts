import { defineTask } from "expo-task-manager";
import { installed } from "../../installed";
import { checkForRuns, taskName } from "./service";

if (installed)
  defineTask(taskName, async () => {
    const { BackgroundTaskResult } = await import("expo-background-task");
    return (await checkForRuns("background"))
      ? BackgroundTaskResult.Success
      : BackgroundTaskResult.Failed;
  });
