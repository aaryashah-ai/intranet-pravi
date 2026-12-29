"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib/cn";
import { initials, toneOf } from "@/shared/lib/format";
import { useApp, type IslandMessage } from "@/shared/store/app-store";

/** Shows the latest message at the top of the screen. */
export function Island() {
  const { island } = useApp();
  return (
    <div role="status" aria-live="polite">
      {island ? <IslandCard key={island.key} message={island} /> : null}
    </div>
  );
}

function IslandCard({ message }: { message: IslandMessage }) {
  const { dismissIsland } = useApp();
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  const touchStart = useRef<number | null>(null);

  const hideAfter = useCallback((ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLeaving(true), ms);
  }, []);
  const hold = () => window.clearTimeout(timer.current);

  useEffect(() => {
    hideAfter(message.durationMs);
    return () => window.clearTimeout(timer.current);
  }, [hideAfter, message.durationMs]);

  useEffect(() => {
    if (!leaving) return;
    const done = window.setTimeout(dismissIsland, 360);
    return () => window.clearTimeout(done);
  }, [leaving, dismissIsland]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLeaving(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const open = () => {
    setLeaving(true);
    message.onOpen?.();
  };

  return (
    <div
      className={cn("pv-island", message.onOpen && "tap", leaving && "out")}
      onClick={message.onOpen ? open : () => setLeaving(true)}
      onMouseEnter={hold}
      onMouseLeave={() => hideAfter(2000)}
      onFocus={hold}
      onBlur={() => hideAfter(2000)}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0].clientY;
      }}
      onTouchEnd={(event) => {
        // flick upwards to dismiss
        if (touchStart.current !== null && touchStart.current - event.changedTouches[0].clientY > 24) {
          event.preventDefault();
          setLeaving(true);
        }
        touchStart.current = null;
      }}
    >
      <i className={message.who ? "n" : undefined} data-tone={message.who ? toneOf(message.who) : undefined} aria-hidden>
        {message.who ? initials(message.who) : null}
      </i>
      <span
        {...(message.onOpen
          ? {
              role: "button",
              tabIndex: 0,
              onKeyDown: (event: React.KeyboardEvent) => {
                if (event.key === "Enter") open();
              },
            }
          : {})}
      >
        {message.title}
        {message.detail ? <small>{message.detail}</small> : null}
      </span>
      <button
        type="button"
        className="pv-x"
        aria-label="Dismiss notification"
        onClick={(event) => {
          event.stopPropagation();
          setLeaving(true);
        }}
      >
        ×
      </button>
    </div>
  );
}
