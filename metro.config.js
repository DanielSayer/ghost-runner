const { getDefaultConfig } = require("expo/metro-config");
const fs = require("node:fs");
const path = require("node:path");
const html = require("./scripts/filmHtml")();
fs.mkdirSync(path.join(__dirname, ".expo"), { recursive: true });
fs.writeFileSync(
  path.join(__dirname, ".expo/film.js"),
  "module.exports=" + JSON.stringify(html),
);
module.exports = getDefaultConfig(__dirname);
