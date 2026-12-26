import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { cameraView, lngLat, basemap } from "../src/maps/basemap";
import { palettes } from "../src/ui/palettes";
import { frame, pins } from "../src/maps/camera";
import { track } from "../src/engine/recording";

test("MapLibre clips native markers at the viewport above the credits", () => {
  const source = readFileSync("src/maps/LibreMap.tsx", "utf8");
  const viewport = source.split(/<Map\b/)[0];
  const wrapper = viewport.slice(viewport.lastIndexOf("<View"));
  assert.match(wrapper, /overflow:\s*["']hidden["']/);
});

test("follow mode keeps both runners inside the padded viewport", () => {
  const runners = [
    { lat: -27.5, lon: 153, t: 0 },
    { lat: -27.503, lon: 153.006, t: 60 },
  ];
  for (const [width, height] of [
    [280, 320],
    [410, 640],
  ]) {
    const area = frame(runners, width, height);
    for (const p of runners) {
      assert.ok(
        (Math.abs(p.lat - area.latitude) / area.latitudeDelta) * height <=
          height / 2 - 62,
      );
      assert.ok(
        (Math.abs(p.lon - area.longitude) / area.longitudeDelta) * width <=
          width / 2 - 49,
      );
    }
    assert.deepEqual(frame([...runners].reverse(), width, height), area);
  }
});
test("coincident runners still have a usable zoom level", () => {
  const p = { lat: 0, lon: 0, t: 1 };
  assert.ok(frame([p, p], 360, 320).latitudeDelta >= 0.0016);
});
test("pins combine loop endpoints and omit kilometre labels beside the finish", () => {
  const points = [0, 0.009, 0].map((lon, t) => ({ lon, lat: 0, t }));
  assert.deepEqual(
    pins(track("loop", points)).map((m) => m.label),
    ["Start / finish", "1"],
  );
  assert.deepEqual(
    pins(track("straight", points.slice(0, 2))).map((m) => m.label),
    ["Start", "Finish"],
  );
});

test("MapLibre follows the selected span with longitude first and room for markers", () => {
  const p = { lat: -27.5, lon: 153, t: 0 };
  const end = { lat: -27.5, lon: 153.005, t: 30 };
  const whole = cameraView([p, end, { ...end, lon: 153.05 }], 360, 210);
  const segment = cameraView([p, end], 360, 210);
  assert.deepEqual(lngLat(p), [153, -27.5]);
  assert.deepEqual(segment.center, [153.0025, -27.5]);
  assert.ok(segment.zoom > whole.zoom);
  const pixels = (512 * 2 ** segment.zoom * (end.lon - p.lon)) / 360;
  assert.ok(pixels <= 260.001 && pixels > 0);
  assert.ok(Number.isFinite(cameraView([p, p], 360, 210).zoom));
});
test("street styles use OpenFreeMap and match route contrast to the background", () => {
  const root = "https://tiles.openfreemap.org/styles/";
  for (const theme of palettes) {
    assert.deepEqual(basemap("Route", theme), {
      url: undefined,
      palette: theme,
    });
    assert.deepEqual(basemap("Streets", theme), {
      url: root + (theme.dark ? "dark" : "positron"),
      palette: theme,
    });
    for (const [choice, name] of [
      ["Light", "positron"],
      ["Dark", "dark"],
      ["Colour", "liberty"],
    ] as const) {
      const { url, palette } = basemap(choice, theme);
      assert.equal(url, root + name);
      assert.equal(palette.dark, choice === "Dark");
      if (theme.dark === palette.dark) assert.equal(palette, theme);
    }
  }
});
