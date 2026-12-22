export function replayClock(initialTime: number) {
  let time = initialTime;
  let lastDisplay = -Infinity;
  const listeners = new Set<() => void>();
  return {
    read: () => time,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    seek(next: number) {
      time = next;
      for (const listener of listeners) listener();
    },
    // Keep the map at display cadence. The chart and controls need fewer renders.
    tick(next: number, now: number, stop: number) {
      this.seek(Math.min(next, stop));
      if (time < stop && now - lastDisplay < 80) return;
      lastDisplay = now;
      return time;
    },
  };
}
