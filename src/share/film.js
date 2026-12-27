/* global HME */
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const {
  bg,
  panel,
  ink,
  sub,
  you,
  ghost,
  contour,
  terrain: ground,
  onAccent,
} = window.palette;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
const distance = (m, unit) =>
  unit === "mi"
    ? (m / 1609.344).toFixed(2) + " mi"
    : m < 1000
      ? Math.round(m) + " m"
      : (m / 1000).toFixed(2) + " km";
function clock(t) {
  const tenths = Math.round(t * 10);
  return (
    Math.floor(tenths / 600) +
    ":" +
    String(Math.floor(tenths / 10) % 60).padStart(2, "0") +
    "." +
    (tenths % 10)
  );
}
function seconds(g) {
  return Math.abs(g) < 0.1 ? "<0.1s" : Number(Math.abs(g).toFixed(1)) + "s";
}
function type(
  str,
  x,
  y,
  size,
  color = ink,
  align = "center",
  display = false,
  width = 615,
) {
  const set = (px) => {
    ctx.font = px + (display ? "px Display" : "px Body");
    ctx.letterSpacing = display ? -0.022 * px + "px" : "0px";
  };
  ctx.fillStyle = color;
  ctx.textAlign = align;
  set(size);
  // Scale long lines down whole. fillText's own limit squashes the letters.
  const wide = ctx.measureText(str).width;
  if (wide > width) set((size * width) / wide);
  ctx.fillText(str, x, y);
}
// Every digit takes the same room, so a running clock does not shake.
function ticker(str, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.font = size + "px Display";
  ctx.letterSpacing = "0px";
  const digit = ctx.measureText("0").width;
  const widths = [...str].map((s) =>
    /\d/.test(s) ? digit : ctx.measureText(s).width,
  );
  let left = x - widths.reduce((a, b) => a + b, 0) / 2;
  [...str].forEach((s, i) => {
    ctx.fillText(s, left + widths[i] / 2, y);
    left += widths[i];
  });
}
function stroke(points, color, w) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}
function dot(x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
const body = new Path2D(window.mark.body);
const eyes = new Path2D(window.mark.eyes);
function masthead(metres, unit) {
  ctx.save();
  ctx.translate(34, 62);
  ctx.scale(1.35, 1.35);
  ctx.fillStyle = you;
  ctx.fill(body);
  ctx.lineCap = "round";
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = bg;
  ctx.stroke(eyes);
  ctx.restore();
  type("Ghost Runner", 112, 108, 38, ink, "left", true);
  type(distance(metres, unit), 684, 107, 28, sub, "right");
}

// Prepaint decorative contour lines using the Course map's terrain motif.
// No part of the path is derived from GPS coordinates.
const terrain = document.createElement("canvas");
terrain.width = 720;
terrain.height = 1600;
const map = terrain.getContext("2d");
map.fillStyle = ground;
map.fillRect(0, 0, 720, 1600);
for (const [cx, cy, phase] of [
  [25, 0, 0],
  [680, 560, 1],
  [60, 1010, 2],
  [25, 1600, 0],
]) {
  for (let i = 0; i < 24; i++) {
    const r = 14 + 16 * i;
    map.beginPath();
    for (let j = 0; j <= 100; j++) {
      const a = (j * Math.PI) / 50;
      const b =
        r *
        (1 +
          0.14 * Math.sin(a * 3 + phase + r * 0.003) +
          0.06 * Math.cos(a * 5));
      map.lineTo(cx + Math.cos(a) * b * 1.35, cy + Math.sin(a) * b * 0.84);
    }
    map.strokeStyle = contour + (i % 5 ? "57" : "9a");
    map.lineWidth = i % 5 ? 1.5 : 2;
    map.stroke();
  }
}
function marker([x, y], self) {
  const color = self ? you : ghost,
    side = self ? -1 : 1;
  const left = self ? x - 134 : x + 28;
  const connector = [
    [x, y],
    [x + side * 40, y],
  ];
  stroke(connector, bg, 9);
  stroke(connector, color, 4);
  ctx.beginPath();
  ctx.roundRect(left, y - 25, 106, 50, 14);
  ctx.fillStyle = color;
  ctx.fill();
  type(self ? "You" : "Ghost", left + 53, y + 9, 26, onAccent);
  dot(x, y, self ? 15 : 23, bg);
  dot(x, y, self ? 11 : 19, color);
  if (!self) dot(x, y, 14, bg);
}
function course(a, b) {
  // Distance controls the camera. Widen the field for unusually large gaps.
  const zoom = Math.min(6200, 350 / Math.max(0.001, Math.abs(a - b)));
  const mid = (a + b) / 2,
    offset = (mid * 6200) % 1600;
  const xy = (f) => [
    360 + 122 * Math.sin(f * 31) + 54 * Math.sin(f * 53 + 1),
    633 + (mid - f) * zoom,
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(32, 349, 656, 568, 38);
  ctx.clip();
  ctx.drawImage(terrain, 0, offset - 1600);
  ctx.drawImage(terrain, 0, offset);
  const path = [];
  for (let k = 0; k <= 800; k++)
    if (Math.abs(k / 800 - mid) * zoom < 320) path.push(xy(k / 800));
  ctx.lineJoin = "round";
  stroke(path, bg, 19);
  stroke(path, sub, 7);
  // The only coloured stretch is the ground between the two efforts.
  const chase = Array.from({ length: 41 }, (_, k) =>
    xy(a + ((b - a) * k) / 40),
  );
  stroke(chase, a > b ? you : ghost, 10);
  for (const f of [0, 1]) {
    const [x, y] = xy(f);
    for (let k = 0; k < 10; k++)
      for (let row = 0; row < 2; row++) {
        ctx.fillStyle = (k + row) % 2 ? bg : ink;
        ctx.fillRect(x - 50 + k * 10, y - 10 + row * 10, 10, 10);
      }
    type(f ? "Finish" : "Start", x, y + (f ? -40 : 60), 24);
  }
  marker(xy(b), false);
  marker(xy(a), true);
  ctx.restore();
}
function at(values, f) {
  const i = clamp(f) * (values.length - 1),
    j = Math.floor(i);
  return values[j] + ((values[j + 1] ?? values[j]) - values[j]) * (i - j);
}
// Both markers use the same elapsed time. The lead is measured at the
// last checkpoint reached by both runners, as are the two split clocks.
// The finish shows both final times even if the trailing marker is still short.
function position(values, time) {
  if (time >= values[values.length - 1]) return 1;
  let lo = 0,
    hi = values.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (values[mid] <= time) lo = mid;
    else hi = mid;
  }
  return (
    (lo + clamp((time - values[lo]) / (values[hi] - values[lo]))) /
    (values.length - 1)
  );
}
function chart(gaps, f) {
  const scale = 43 / Math.max(5, ...gaps.map(Math.abs));
  const xy = (p) => [54 + p * 612, 997 - at(gaps, p) * scale];
  stroke(
    [
      [54, 997],
      [666, 997],
    ],
    sub + "66",
    2,
  );
  const path = [];
  for (let i = 0; i < f * (gaps.length - 1); i++)
    path.push(xy(i / (gaps.length - 1)));
  path.push(xy(f));
  stroke(path, ink, 5);
  dot(...xy(f), 10, at(gaps, f) >= 0 ? you : ghost);
}
function frame({ times, splits, gaps, moment }, t) {
  const hook = t < 2,
    finish = t >= 12;
  const other = splits.map((v, i) => v + gaps[i]);
  const duration = Math.min(...times);
  // Slow down over the last tenth and hold the instant of the first finish.
  const replay = clamp((t - 2) / 10);
  const elapsed =
    replay < 0.7 ? (replay * 0.9) / 0.7 : 0.9 + (replay - 0.7) / 3;
  const checkpoint = moment / (gaps.length - 1);
  const time = hook
    ? Math.max(splits[moment], other[moment])
    : finish
      ? duration
      : duration * elapsed;
  const a = position(splits, time),
    b = position(other, time);
  const f = hook ? checkpoint : finish ? 1 : Math.min(a, b);
  const gap = at(gaps, f),
    level = finish ? gap === 0 : Math.abs(gap) < 0.05;
  return { hook, finish, other, a, b, f, gap, level };
}
function draw(data, t) {
  const { metres, times, splits, gaps } = data;
  const { hook, finish, other, a, b, f, gap, level } = frame(data, t);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 720, 1280);
  masthead(metres, data.unit);
  course(a, b);
  ctx.beginPath();
  ctx.roundRect(32, 937, 656, 291, 38);
  ctx.fillStyle = panel;
  ctx.fill();
  chart(gaps, f);
  const who = gap > 0 ? "You lead" : "Ghost leads";
  const title = level
    ? finish
      ? "Dead heat"
      : "Side by side"
    : finish
      ? (gap > 0 ? "You win" : "Ghost wins") + " by " + seconds(gap)
      : hook
        ? (gap > 0 ? "Ghost trails by " : "You trail by ") + seconds(gap)
        : who + " by " + Math.abs(gap).toFixed(1) + "s";
  type(
    finish ? "Finish" : "At " + distance(metres * f, data.unit),
    360,
    200,
    28,
    sub,
  );
  type(
    title,
    360,
    282 + 14 * (1 - ease((t - (finish ? 12 : hook ? 0 : 2)) * 4)),
    70,
    ink,
    "center",
    true,
    620,
  );
  for (let n = 0; n < 2; n++) {
    const x = n ? 525 : 195,
      accent = n ? ghost : you;
    type(n ? "Ghost" : "You", x, 1106, 28, accent);
    ticker(
      clock(finish ? times[n] : at(n ? other : splits, f)),
      x,
      1178,
      70,
      ink,
    );
    if (finish && (n ? gap < 0 : gap > 0)) {
      const w = 110 * ease((t - 12) * 2);
      stroke(
        [
          [x - w, 1205],
          [x + w, 1205],
        ],
        accent,
        6,
      );
    }
  }
}

const send = (msg) =>
  window.ReactNativeWebView?.postMessage(JSON.stringify(msg));
let animation;
window.preview = async (data) => {
  cancelAnimationFrame(animation);
  await Promise.all([
    document.fonts.load("80px Display"),
    document.fonts.load("28px Body"),
  ]);
  const start = performance.now();
  function loop(now) {
    draw(data, ((now - start) / 1000) % 15);
    animation = requestAnimationFrame(loop);
  }
  loop(start);
  send({ ready: true });
};
window.renderFilm = async (data) => {
  cancelAnimationFrame(animation);
  const encoder = await HME.createH264MP4Encoder();
  try {
    Object.assign(encoder, {
      width: 720,
      height: 1280,
      frameRate: 24,
      speed: 8,
      quantizationParameter: 20,
    });
    encoder.initialize();
    for (let frame = 0; frame < 360; frame++) {
      draw(data, frame / 24);
      encoder.addFrameRgba(ctx.getImageData(0, 0, 720, 1280).data);
      if (frame % 6 === 0) {
        send({ progress: Math.round((frame / 360) * 100) });
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    encoder.finalize();
    const bytes = encoder.FS.readFile(encoder.outputFilename);
    let encoded = "";
    for (let i = 0; i < bytes.length; i += 24576) {
      const chunk = btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
      if (window.ReactNativeWebView) send({ chunk });
      else encoded += chunk;
    }
    send({ done: true });
    return encoded;
  } finally {
    encoder.delete();
  }
};
