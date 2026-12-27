export function whenIdle(callback: () => void, delay: number) {
  if (typeof requestIdleCallback === "undefined") {
    const timer = setTimeout(callback, delay);
    return () => clearTimeout(timer);
  }
  const task = requestIdleCallback(callback);
  return () => cancelIdleCallback(task);
}
