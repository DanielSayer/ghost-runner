export type XY = [number, number];

// Sample each joint once and keep distance along the original path even if a fix is dropped.
export function* walk(path: XY[], step = 5) {
  let d = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i],
      [bx, by] = path[i + 1],
      len = Math.hypot(bx - ax, by - ay),
      n = Math.max(1, Math.round(len / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      if (k) d += len / n;
      const f = k / n;
      yield {
        x: ax + f * (bx - ax),
        y: ay + f * (by - ay),
        d,
        last: i === path.length - 2 && k === n,
      };
    }
  }
}
