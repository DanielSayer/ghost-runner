// The drawer extends behind the system bars. Keep the last row clear
// even when there are enough years to scroll.
export function dateRangeInsets(insets: {
  left: number;
  right: number;
  bottom: number;
}) {
  return {
    paddingTop: 8,
    paddingLeft: Math.max(20, insets.left),
    paddingRight: Math.max(20, insets.right),
    paddingBottom: insets.bottom + 16,
  };
}
