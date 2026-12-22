// Router receives document-open events before the library has finished loading.
let pending: string[] = [];
const listeners = new Set<() => void>();
export function notifyIncoming() {
  listeners.forEach((listener) => listener());
}
export function receiveDocument(uri: string) {
  if (!/^(file|content):\/\//i.test(uri)) return false;
  pending.push(uri);
  notifyIncoming();
  return true;
}
export function takeDocuments() {
  const result = pending;
  pending = [];
  return result;
}
export function hasDocuments() {
  return pending.length > 0;
}
export function watchDocuments(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
