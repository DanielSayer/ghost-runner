import { useEffect } from "react";

export function useMapTimeout(enabled: boolean, failed: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(failed, 15000);
    return () => clearTimeout(timer);
  }, [enabled, failed]);
}
