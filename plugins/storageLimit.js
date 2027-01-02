const { withGradleProperties } = require("expo/config-plugins");

// AsyncStorage stops at 6 MB on Android by default. A save briefly keeps two
// copies of every run, so that only fits a few dozen.
const key = "AsyncStorage_db_size_in_MB";
module.exports = (config) =>
  withGradleProperties(config, (mod) => {
    mod.modResults = mod.modResults.filter((p) => p.key !== key);
    mod.modResults.push({ type: "property", key, value: "1024" });
    return mod;
  });
