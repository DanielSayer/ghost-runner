// Router receives document-open events before the library has finished loading.
let pending: string[] = [];
const listeners = new Set<() => void>();
export const localUri = (uri: string) => /^(file|content):\/\//i.test(uri);
let sharePending = false;
export function takeShareIntent() {
  const pending = sharePending;
  sharePending = false;
  return pending;
}
export function notifyIncoming() {
  sharePending = true;
  notifyListeners();
}
function notifyListeners() {
  listeners.forEach((listener) => listener());
}
export function receiveDocument(uri: string) {
  if (!localUri(uri)) return false;
  pending.push(uri);
  notifyListeners();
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
