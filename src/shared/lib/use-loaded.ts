"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "@/shared/store/app-store";

/** Sent on the window when everything on the screen should be read again. */
export const DATA_CHANGED = "pravi-data-changed";

/** Reads something from the backend for one page or panel. key says what it is about. */
export function useLoaded<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; value?: T; error?: string }>({ key });
  const latest = useRef(load);
  const latestKey = useRef(key);
  useEffect(() => {
    latest.current = load;
    latestKey.current = key;
  });
  const reload = useCallback(async () => {
    try {
      const value = await latest.current();
      // a slow answer for an earlier record must not replace the one on the screen
      if (latestKey.current === key) setState({ key, value });
    } catch (problem) {
      if (latestKey.current !== key) return;
      setState((s) => ({ key, value: s.key === key ? s.value : undefined, error: errorText(problem) }));
    }
  }, [key]);
  useEffect(() => {
    void reload();
  }, [reload]);
  // something was changed from outside this page, by a task in Ask Sarthi
  useEffect(() => {
    window.addEventListener(DATA_CHANGED, reload);
    return () => window.removeEventListener(DATA_CHANGED, reload);
  }, [reload]);
  // what was loaded for another record is never shown for this one
  return { value: state.key === key ? state.value : undefined, error: state.key === key ? state.error : undefined, reload };
}
