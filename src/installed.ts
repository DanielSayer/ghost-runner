import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";

export const installed = Platform.OS !== "web" && !isRunningInExpoGo();
