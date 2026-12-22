import { test } from "node:test";
import assert from "node:assert/strict";
import { palettes, savedPalette } from "../src/ui/palettes";
import { themedFilm } from "../src/share/filmTheme";

test("saved themes round trip and unavailable themes fall back to Night", () => {
  for (const p of palettes) assert.equal(savedPalette(p.name), p);
  for (const invalid of [null, "", "removed"])
    assert.equal(savedPalette(invalid).name, "Night");
});
function luminance(hex: string) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)!
    .map((v) => {
      const s = parseInt(v, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function readable(name: string, a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  assert.ok(
    (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) >= 4.5,
    [name, a, b].join(" "),
  );
}
test("text, runner labels and actions stay readable in every theme", () => {
  for (const p of palettes) {
    for (const surface of [p.bg, p.panel]) {
      for (const text of [
        p.ink,
        p.sub,
        p.you,
        p.ghost,
        p.warning,
        p.destructive,
        ...p.zones,
      ])
        readable(p.name, text, surface);
    }
    for (const accent of [p.you, p.ghost, p.destructive])
      readable(p.name, p.onAccent, accent);
  }
});
test("the offline film receives the selected colours before painting terrain", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const html = require("../scripts/filmHtml")();
  for (const p of palettes) {
    const result = themedFilm(html, p);
    const match = result.match(/window\.palette=(\{.*?\});/);
    assert.ok(match && match.index! < result.indexOf("map.fillStyle"));
    assert.deepEqual(JSON.parse(match[1]), p);
  }
});
