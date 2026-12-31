"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface Group {
  busy: boolean;
  /** Returns what ends it. */
  start: () => () => void;
}
const GroupContext = createContext<Group | null>(null);

/** While one button inside is working, the others cannot be pressed. For choices such as Approve and Reject. */
export function OneAtATime({ children }: { children: ReactNode }) {
  const [running, setRunning] = useState(0);
  const start = useCallback(() => {
    setRunning((n) => n + 1);
    return () => setRunning((n) => n - 1);
  }, []);
  const group = useMemo(() => ({ busy: running > 0, start }), [running, start]);
  return <GroupContext.Provider value={group}>{children}</GroupContext.Provider>;
}

export const useGroup = () => useContext(GroupContext);

/** Follows the promise of a click: "working" until it ends, and "blocked" also while a neighbour is working. */
export function useWork() {
  const group = useGroup();
  const [working, setWorking] = useState(false);
  const track = (result: unknown) => {
    if (!(result instanceof Promise)) return;
    setWorking(true);
    const end = group?.start();
    void result.finally(() => {
      setWorking(false);
      end?.();
    });
  };
  return { working, blocked: working || !!group?.busy, track };
}
