/* global HME */
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const lime = "#d0fc50",
  lilac = "#be9aff",
  white = "#f7f7ed",
  grey = "#afb4bc",
  black = "#0d0f11";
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
  color = white,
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
function draw({ metres, times, gaps, moment }, t) {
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
  const color = gap > 0 ? lime : gap < 0 ? lilac : white;
  const scale = 218 / Math.max(10, ...gaps.map(Math.abs));
  const y = (k) => 955 - (535 * k) / end;
  const x = (g, side) => 360 + side * g * scale;
  ctx.fillStyle = black;
  ctx.fillRect(0, 0, 720, 1280);
  const glow = ctx.createRadialGradient(360, y(i), 0, 360, y(i), 595);
  glow.addColorStop(0, color + "21");
  glow.addColorStop(1, black);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 720, 1280);
  // Slashed timing marks and the race masthead.
  for (let n = 0; n < 3; n++)
    stroke(
      [
        [54 + n * 13, 119],
        [66 + n * 13, 91],
      ],
      n === 2 ? lilac : lime,
      8,
    );
  type("GHOST RUNNER", 108, 119, 35, white, "left", true);
  type(distance(metres), 665, 119, 27, white, "right");
  stroke(
    [
      [50, 146],
      [670, 146],
    ],
    "#44484b",
    2,
  );
  const behind = peak > 0 ? "GHOST" : "YOU";
  const title = hook
    ? Math.abs(peak) < 0.1
      ? "TOO CLOSE TO CALL"
      : behind + " " + seconds(peak) + " BACK"
    : finish
      ? margin === 0
        ? "DEAD HEAT"
        : (margin > 0 ? "YOU WIN" : "GHOST WINS") + " BY " + seconds(margin)
      : Math.abs(gap) < 0.05
        ? "NECK AND NECK"
        : (gap > 0 ? "YOU" : "GHOST") + " +" + seconds(gap);
  const sub = hook
    ? "AT " + distance((metres * moment) / end)
    : finish
      ? "FINAL GAP"
      : "SPLIT  /  " + distance(metres * progress);
  const beat = hook ? t : finish ? t - 12 : t - 2;
  ctx.globalAlpha = hook ? clamp((1.75 - t) * 10) : 1;
  type(sub, 360, 209, 27, grey);
  type(
    title,
    360,
    326 + 25 * (1 - ease(beat * 3)),
    105,
    hook ? white : color,
    "center",
    true,
  );
  ctx.globalAlpha = 1;
  type("BEHIND", 54, 382, 21, grey, "left");
  type("AHEAD", 666, 382, 21, grey, "right");
  for (let n = 0; n <= 50; n++) {
    const h = y((n * end) / 50);
    const w = n % 5 ? 7 : 20;
    stroke(
      [
        [360 - w, h],
        [360 + w, h],
      ],
      "#707477",
      2,
    );
    if (n % 5 === 0)
      stroke(
        [
          [49, h],
          [671, h],
        ],
        "#ffffff19",
        2,
      );
  }
  stroke(
    [
      [360, 420],
      [360, 955],
    ],
    "#ffffff49",
    2,
  );
  const head = y(i);
  stroke(
    [
      [49, head],
      [671, head],
    ],
    color + "88",
    2,
  );
  // Both markers are at the same checkpoint. Horizontal separation
  // encodes time, so even on a long course a small pass stays visible.
  for (const side of [-1, 1]) {
    const ink = side === 1 ? lime : lilac;
    const path = [];
    for (let k = 0; k <= j; k++) path.push([x(gaps[k], side), y(k)]);
    const px = x(gap, side);
    path.push([px, head]);
    ctx.lineJoin = "round";
    stroke(path, ink + "12", 40);
    stroke(path, ink + "27", 23);
    stroke(path, ink, side === 1 ? 10 : 13);
    if (side === -1) stroke(path, black, 5);
    for (let k = Math.floor((t * 70) % 85); k < j - 15; k += 85) {
      const [a, b] = path[k];
      stroke(
        [
          [a - 8, b + 6],
          [a, b - 3],
          [a + 8, b + 6],
        ],
        white,
        3,
      );
    }
  }
  for (const side of [-1, 1]) {
    const px = x(gap, side),
      ink = side === 1 ? lime : lilac;
    const radius = side === 1 ? 15 : 25;
    dot(px, head, radius + 10 + 6 * Math.sin(t * 6), ink + "28");
    dot(px, head, radius, ink);
    if (side === -1) dot(px, head, 19, black);
  }
  for (const side of [1, -1]) {
    const ink = side === 1 ? lime : lilac,
      mid = 360 - side * 156;
    const name = side === 1 ? "YOU" : "GHOST";
    dot(mid - 65, 1034, 11, ink);
    if (side === -1) dot(mid - 65, 1034, 6, black);
    type(name, mid - 42, 1044, 29, ink, "left");
    if (finish)
      type(
        clock(times[side === 1 ? 0 : 1]),
        mid,
        1125,
        76,
        finish ? ink : white,
        "center",
        true,
      );
  }
  if (!finish) {
    type(
      hook
        ? "THE CHASE"
        : Math.abs(gap) < 0.05
          ? "LEVEL"
          : gap > 0
            ? "YOU LEAD"
            : "GHOST LEADS",
      360,
      1126,
      69,
      white,
      "center",
      true,
    );
  }
  stroke(
    [
      [50, 1170],
      [670, 1170],
    ],
    "#414448",
    4,
  );
  stroke(
    [
      [50, 1170],
      [50 + 620 * progress, 1170],
    ],
    color,
    5,
  );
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
