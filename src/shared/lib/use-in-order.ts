import { useCallback, useRef } from "react";

/** Runs work one after the other, in the order in which it was asked for. Work that fails does not stop the next. */
export function useInOrder() {
  const last = useRef<Promise<unknown>>(Promise.resolve());
  return useCallback(<T>(work: () => Promise<T>): Promise<T> => {
    const next = last.current.then(work);
    last.current = next.catch(() => undefined);
    return next;
  }, []);
}
