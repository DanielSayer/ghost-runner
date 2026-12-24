import { isRunningInExpoGo } from "expo";
import type { MapProps } from "./mapProps";
import type { ComponentType } from "react";

export type Mode = "section" | "overview" | "follow" | "manual";
export type GeographicProps = Omit<MapProps, "children"> & {
  mode: Mode;
  manual: () => void;
  failed: () => void;
  segmentPreview?: boolean;
  interactive?: boolean;
};

// MapLibre resolves native modules on import. Expo Go only bundles react-native-maps.
/* eslint-disable @typescript-eslint/no-require-imports */
export const Geographic: ComponentType<GeographicProps> = isRunningInExpoGo()
  ? require("./ExpoGoMap").Geographic
  : require("./LibreMap").Geographic;
