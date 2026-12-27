import { timelineAtlas } from "../src/explore/periods";
import {
  indexRuns,
  historyLines,
  paint,
  hits,
  pad,
  type Box,
} from "../src/explore/atlas";

function synthetic(count: number, spread: boolean) {
  return Array.from({ length: count }, (_, i) => {
    const x = spread ? (i % 40) * 0.2 : 0,
      y = spread ? Math.floor(i / 40) * 0.2 : 0;
    return {
      start: i * 86400,
      name: "Synthetic " + i,
      distance: 4995,
      duration: 999,
      points: Array.from({ length: 1000 }, (_, j) => ({
        lon: x + j * 0.00004,
        lat: y + 0.004 * Math.sin(j * 0.014) + 0.000035 * Math.sin(i + j * 0.1),
        d: j * 5,
        t: j,
      })),
    };
  });
}
function measure<T>(name: string, startWork: () => Generator<void, T>) {
  const start = performance.now();
  const work = startWork();
  for (;;) {
    const r = work.next();
    if (r.done) {
      console.log(name, Math.round(performance.now() - start), "ms");
      return r.value;
    }
  }
}
for (const spread of [false, true]) {
  const runs = synthetic(1200, spread);
  console.log(spread ? "spread" : "dense");
  const before = process.memoryUsage().heapUsed;
  const atlas = measure("cold", () => indexRuns(runs));
  measure("warm", () => indexRuns(runs));
  const box: Box = pad(atlas.bounds, 0.002);
  const scene = measure("overview", () =>
    paint(atlas, box, (box[2] - box[0]) / 120),
  );
  console.log(
    "edges",
    scene.lines.flat().length,
    "heap delta MB",
    (process.memoryUsage().heapUsed - before) / 1e6,
  );
  measure("cached overview", () => paint(atlas, box, (box[2] - box[0]) / 120));
  const history = measure("timeline index and overview", () =>
    paint(timelineAtlas(atlas), box, (box[2] - box[0]) / 120),
  );
  const frames = performance.now();
  let edges = 0;
  for (let i = 1; i <= 96; i++) {
    const bands = historyLines(
      history,
      Math.ceil((i * runs.length) / 96),
      false,
    );
    edges += bands.reduce((n, b) => n + b.length, 0);
  }
  console.log(
    "96 SVG timeline band updates",
    Math.round(performance.now() - frames),
    "ms, total edge references",
    edges,
  );
  measure("zoom", () => paint(atlas, [0.017, -0.003, 0.024, 0.003], 0.00006));
  const start = performance.now();
  console.log(
    "hits",
    hits(atlas, [0.02, 0.00263], 0.00015).length,
    performance.now() - start,
    "ms",
  );
}
