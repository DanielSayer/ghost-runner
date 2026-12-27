export function customBounds(start: string, end: string, distance: number) {
  if (!start.trim() || !end.trim()) return;
  const from = Number(start);
  const requested = Number(end);
  // Allow a rounded finish draft, but require real ground after the start.
  const to = Math.min(requested, distance);
  if (from >= 0 && requested <= Math.ceil(distance) && from < to)
    return { from, to };
}
