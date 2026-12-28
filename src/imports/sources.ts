export const limits = {
  files: 200,
  file: 8 * 1024 * 1024,
  archive: 32 * 1024 * 1024,
  total: 64 * 1024 * 1024,
};
export type Source = {
  name: string;
  indoor?: boolean;
  size?: number;
  read: () => Promise<Uint8Array>;
};
export const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
