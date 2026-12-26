const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

// App resources win over a library's. These replace react-native-screens'
// 200 ms ios_from_right animations with a longer, softer page slide.
module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    (mod) => {
      fs.cpSync(
        path.join(__dirname, "res"),
        path.join(mod.modRequest.platformProjectRoot, "app/src/main/res"),
        { recursive: true },
      );
      return mod;
    },
  ]);
