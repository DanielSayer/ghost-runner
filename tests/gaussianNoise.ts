export function gaussianNoise(seed: number, noise: number) {
  const next = () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
  return () =>
    noise *
    Math.sqrt(-2 * Math.log(1 - next())) *
    Math.cos(2 * Math.PI * next());
}
