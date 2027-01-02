"use client";

import { Bell, Info, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { cn } from "@/shared/lib/cn";
import { currentToasts, dismissToast, subscribeToasts, type Toast } from "@/shared/lib/toasts";
import { EASE, FOCUS_RING } from "@/shared/ui/styles";

const NONE: Toast[] = [];
/** After the pointer leaves, a message stays this long. */
const AFTER_HOVER_MS = 2000;
/** Work that takes longer than this gets a word about it. */
const SLOW_AFTER_MS = 6000;

/** The messages at the top of the screen, the newest first. */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, currentToasts, () => NONE);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") currentToasts().forEach((t) => t.kind !== "working" && dismissToast(t.id));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pv-toasts"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} held={held} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ toast, held, ref }: { toast: Toast; held: boolean; ref?: React.Ref<HTMLDivElement> }) {
  const { id, kind, title, detail, action, durationMs, count, version } = toast;
  const [opening, startOpening] = useTransition();
  const [opened, setOpened] = useState(false);
  const [slow, setSlow] = useState(false);
  const wasHeld = useRef(false);
  const touchStart = useRef<number | null>(null);
  const working = kind === "working";
  const stays = held || opened || !durationMs;

  useEffect(() => {
    if (held) wasHeld.current = true;
    if (stays) return;
    const timer = window.setTimeout(() => dismissToast(id), wasHeld.current ? AFTER_HOVER_MS : durationMs);
    wasHeld.current = false;
    return () => window.clearTimeout(timer);
  }, [id, version, durationMs, held, stays]);
  useEffect(() => {
    if (!working) return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [working]);
  // it stays, with a spinner, until the page it opens is there
  useEffect(() => {
    if (opened && !opening) dismissToast(id);
  }, [opened, opening, id]);

  const note = detail ?? (working && slow ? "This takes a little longer than usual." : undefined);
  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: -24, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -14, scale: 0.96, transition: { duration: 0.18, ease: EASE } }}
      transition={{ type: "spring", bounce: 0.18, duration: 0.45 }}
      className="pv-toast"
      data-kind={kind}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0].clientY;
      }}
      onTouchEnd={(event) => {
        // flick upwards to dismiss
        if (!working && touchStart.current !== null && touchStart.current - event.changedTouches[0].clientY > 24) dismissToast(id);
        touchStart.current = null;
      }}
    >
      <span className="mark" aria-hidden>
        <Mark key={kind} kind={kind} />
      </span>
      <motion.div layout="position" className="say" role={kind === "error" ? "alert" : undefined}>
        <p>
          {title}
          {count > 1 ? (
            <motion.b key={count} initial={{ scale: 1.35 }} animate={{ scale: 1 }}>
              <span aria-hidden>×{count}</span>
              <span className="sr-only">, {count} times</span>
            </motion.b>
          ) : null}
        </p>
        {note ? <small>{note}</small> : null}
      </motion.div>
      {action ? (
        <button
          type="button"
          className={cn("do", FOCUS_RING)}
          disabled={opened}
          aria-busy={opening || undefined}
          onClick={() => {
            setOpened(true);
            startOpening(() => action.onClick());
          }}
        >
          {opening ? <i className="pv-wheel" aria-hidden /> : null}
          {action.label}
        </button>
      ) : null}
      {working ? null : (
        <button type="button" className={cn("shut", FOCUS_RING)} aria-label="Dismiss message" onClick={() => dismissToast(id)}>
          <X aria-hidden />
        </button>
      )}
    </motion.div>
  );
}

/** Lines that draw themselves once the work is done, or has failed. */
const LINES = { done: ["m6 12.5 4 4L18 8"], error: ["M12 7v6", "M12 17v.01"] };

function Mark({ kind }: { kind: Toast["kind"] }) {
  if (kind === "working") return <i className="pv-wheel" />;
  if (kind === "news") return <Bell className="rings" />;
  if (kind === "info") return <Info />;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      {LINES[kind].map((d, i) => (
        <motion.path key={d} d={d} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.32, delay: 0.08 + i * 0.2, ease: EASE }} />
      ))}
    </svg>
  );
}
