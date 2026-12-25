import { isRunningInExpoGo } from "expo";
import type { ComponentType } from "react";
import type { Props } from "./view";
/* eslint-disable @typescript-eslint/no-require-imports */
const Surface: ComponentType<Props> = isRunningInExpoGo()
  ? require("./Canvas").default
  : require("./NativeAtlas").default;
export default Surface;
