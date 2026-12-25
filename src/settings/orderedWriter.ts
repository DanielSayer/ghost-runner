export function orderedWriter<T>(write: (value: T) => Promise<void>) {
  let pending = Promise.resolve();
  return (value: T) => {
    const result = pending.then(() => write(value));
    pending = result.catch(() => {});
    return result;
  };
}
