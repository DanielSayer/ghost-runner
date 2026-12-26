import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("page transition overrides still match react-native-screens resources", () => {
  const ours = "plugins/pageTransition/res/anim";
  const library = "node_modules/react-native-screens/android/src/main/res";
  const names = fs
    .readdirSync(library, { recursive: true, encoding: "utf8" })
    .map((file) => path.basename(file))
    .filter((file) => file.startsWith("rns_ios_from_right_"));
  assert.deepEqual(fs.readdirSync(ours).sort(), [...new Set(names)].sort());
});
