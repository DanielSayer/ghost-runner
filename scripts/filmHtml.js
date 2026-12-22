const fs = require("node:fs");
const path = require("node:path");

// Package the renderer and its WASM encoder offline. Metro and the sample
// command read the same sources. Restart Metro after editing the film.
function filmHtml() {
  const read = (file, encoding = "utf8") =>
    fs.readFileSync(path.join(__dirname, "..", file), encoding);
  const font = read(
    "node_modules/@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf",
    "base64",
  );
  const inter = read(
    "node_modules/@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf",
    "base64",
  );
  const encoder = read(
    "node_modules/h264-mp4-encoder/embuild/dist/h264-mp4-encoder.web.js",
  );
  return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
 @font-face{font-family:Race;src:url(data:font/ttf;base64,${font})}
 @font-face{font-family:Inter;src:url(data:font/ttf;base64,${inter})}
 body{margin:0;overflow:hidden}canvas{display:block;width:100%}
 </style><canvas width="720" height="1280"></canvas>
 <script>${encoder}
 </script><script>window.palette=__FILM_PALETTE__;document.body.style.background=window.palette.bg;</script><script>${read("src/share/film.js")}
 </script>`;
}
module.exports = filmHtml;
