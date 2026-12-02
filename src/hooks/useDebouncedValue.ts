/**
 * Generic React hook returning a debounced copy of a rapidly changing value.
 */

import { useEffect, useState } from "react";

/**
 * Delay propagating `value` updates until `delayMs` elapses without changes.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}
