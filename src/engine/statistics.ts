export function median(values: readonly number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const i = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[i] : (ordered[i - 1] + ordered[i]) / 2;
}

export function recentCut(length: number) {
  return length - Math.min(5, Math.floor(length / 2));
}
