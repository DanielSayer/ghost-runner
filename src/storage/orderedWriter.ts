export function serialQueue() {
  let pending = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>) {
    const result = pending.then(task);
    pending = result.then(
      () => {},
      () => {},
    );
    return result;
  };
}

export function orderedWriter<T>(write: (value: T) => Promise<void>) {
  const enqueue = serialQueue();
  return (value: T) => enqueue(() => write(value));
}
