/* global HME */
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const red = "#c84025",
  navy = "#172937",
  paper = "#f6f4ec",
  muted = "#53616a",
  rule = "#cbcfc9";
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
const distance = (m) =>
  m < 1000 ? Math.round(m) + " M" : (m / 1000).toFixed(2) + " KM";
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
  color = navy,
  align = "center",
  display = false,
  width = 615,
) {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = display ? size + "px Race" : "bold " + size + "px sans-serif";
  ctx.fillText(str, x, y, width);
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
function draw({ metres, times, splits, gaps, moment }, t) {
  const end = gaps.length - 1,
    margin = gaps[end],
    peak = gaps[moment];
  const hook = t < 2,
    finish = t >= 12;
  const progress = hook
    ? (moment / end) * (1 - ease((t - 1.65) / 0.35))
    : clamp((t - 2) / 10);
  const i = progress * end,
    j = Math.floor(i);
  const gap = gaps[j] + ((gaps[j + 1] ?? gaps[j]) - gaps[j]) * (i - j);
  const head = 955 - 515 * progress;
  const scale = 220 / Math.max(10, ...gaps.map(Math.abs));
  const axis = 360;
  const line = (y, ink = rule, w = 2) =>
    stroke(
      [
        [48, y],
        [672, y],
      ],
      ink,
      w,
    );
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 720, 1280);

  // Track lanes form the mark on the timing sheet.
  for (let n = 0; n < 3; n++) {
    ctx.beginPath();
    ctx.arc(86, 120, 34 - n * 11, Math.PI, 1.5 * Math.PI);
    ctx.lineTo(104, 86 + n * 11);
    ctx.strokeStyle = n === 2 ? red : navy;
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  type("GHOST RUNNER", 120, 120, 41, navy, "left", true);
  type(distance(metres), 672, 119, 27, navy, "right");
  line(148, navy, 3);
  const section = hook
    ? "AT " + distance((metres * moment) / end)
    : finish
      ? "FINISH"
      : "AT " + distance(metres * progress);
  const active = hook ? peak : gap;
  const level = finish ? margin === 0 : Math.abs(active) < 0.05;
  const title = level
    ? finish
      ? "DEAD HEAT"
      : "ALL SQUARE"
    : finish
      ? (margin > 0 ? "YOU WIN" : "GHOST WINS") + " BY " + seconds(margin)
      : hook
        ? seconds(peak) + " BEHIND"
        : Math.abs(gap).toFixed(1) + "s AHEAD";
  const who = hook ? (peak > 0 ? "GHOST" : "YOU") : gap > 0 ? "YOU" : "GHOST";
  const accent = level || finish ? navy : who === "YOU" ? red : navy;
  const beat = hook ? t : finish ? t - 12 : t - 2;
  ctx.globalAlpha = hook ? clamp((1.75 - t) * 10) : 1;
  type(finish ? "RESULT" : level ? "LEVEL" : who, 48, 210, 31, accent, "left");
  type(section, 672, 210, 28, muted, "right");
  type(
    title,
    45,
    342 + 18 * (1 - ease(beat * 4)),
    139,
    accent,
    "left",
    true,
    622,
  );
  ctx.globalAlpha = 1;
  type("BEHIND", 48, 404, 22, muted, "left");
  type("AHEAD", 672, 404, 22, muted, "right");
  for (let n = 0; n <= 10; n++) line(440 + 51.5 * n);
  stroke(
    [
      [axis, 440],
      [axis, 955],
    ],
    muted,
    2,
  );
  for (let n = 0; n <= 50; n++) {
    const h = 440 + n * 10.3,
      w = n % 5 ? 4 : 11;
    stroke(
      [
        [axis - w, h],
        [axis + w, h],
      ],
      muted,
      2,
    );
  }
  // The hatched area is the gap at each checkpoint, never geography.
  for (let k = 0; k < j; k += 9) {
    const w = Math.abs(gaps[k]) * scale,
      h = 955 - (515 * k) / end;
    stroke(
      [
        [axis - w, h],
        [axis + w, h],
      ],
      gaps[k] > 0 ? "#eac1b3" : "#c1cbd0",
      2,
    );
  }
  const colors = [red, navy];
  for (const side of [-1, 1]) {
    const ink = side === 1 ? red : navy;
    const path = [];
    for (let k = 0; k <= j; k++)
      path.push([axis + side * gaps[k] * scale, 955 - (515 * k) / end]);
    path.push([axis + side * gap * scale, head]);
    ctx.lineJoin = "round";
    stroke(path, paper, 16);
    stroke(path, ink, 9);
  }
  for (const side of [-1, 1]) {
    const px = axis + side * gap * scale;
    if (side < 0) {
      dot(px, head, 26, paper);
      dot(px, head, 22, navy);
      dot(px, head, 15, paper);
    } else {
      dot(px, head, 15, paper);
      dot(px, head, 12, red);
    }
  }
  line(1000, navy, 3);
  const elapsed =
    splits[j] + ((splits[j + 1] ?? splits[j]) - splits[j]) * (i - j);
  const clocks = finish ? times : [elapsed, elapsed + gap];
  for (let n = 0; n < 2; n++) {
    const left = 48 + 333 * n,
      ink = colors[n];
    dot(left + 11, 1046, 11, ink);
    if (n) dot(left + 11, 1046, 6, paper);
    type(n ? "GHOST" : "YOU", left + 38, 1056, 27, ink, "left");
    type(clock(clocks[n]), left, 1150, 96, ink, "left", true, 280);
    if (finish && (n === 0 ? margin > 0 : margin < 0)) {
      stroke(
        [
          [left, 1176],
          [left + 275 * ease((t - 12) * 2), 1176],
        ],
        ink,
        8,
      );
    }
  }
}

const send = (msg) =>
  window.ReactNativeWebView?.postMessage(JSON.stringify(msg));
let animation;
window.preview = async (data) => {
  cancelAnimationFrame(animation);
  await document.fonts.load("80px Race");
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
