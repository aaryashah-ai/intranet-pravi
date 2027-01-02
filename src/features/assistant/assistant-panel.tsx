"use client";

import { RotateCw, SquarePen, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { useOutsideClick } from "@/shared/ui/popover";
import { EASE } from "@/shared/ui/styles";
import { useAssistant } from "./assistant-provider";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { SarthiMark } from "./sarthi-mark";
import { useResize } from "./use-resize";

/** A click on these leaves it open: a message about what it just did, and the buttons that ask it for a summary. */
const KEEPS_OPEN = ".pv-toasts, .pv-ask-sum";

/** The small round button at the bottom right, and the conversation it opens. A click on the page beside it closes it; the conversation stays. */
export function AssistantPanel() {
  const { status, open, setOpen } = useAssistant();
  const button = useRef<HTMLButtonElement>(null);
  if (!status?.enabled) return null;
  return (
    <div className="pv-ask">
      <AnimatePresence>
        {open ? (
          <OpenPanel
            onClose={() => {
              setOpen(false);
              requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
            }}
          />
        ) : null}
      </AnimatePresence>
      {open ? null : (
        <button ref={button} type="button" className="pv-ask-icon" aria-label="Ask सारथी" title="Ask सारथी" onClick={() => setOpen(true)}>
          <SarthiMark size={36} />
        </button>
      )}
    </div>
  );
}

function OpenPanel({ onClose }: { onClose: () => void }) {
  const { status, setOpen, messages, step, error, retry, startNew } = useAssistant();
  const { size, dragging, edge, line } = useResize();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => panel.current?.querySelector("textarea")?.focus({ preventScroll: true }), []);
  // the keyboard goes to what was clicked, not back to the round button
  useOutsideClick((target) => !panel.current?.contains(target) && !target.closest(KEEPS_OPEN), () => setOpen(false));
  // a pressed button often leaves with its question. The keyboard then stays in the panel
  const inside = useRef(true);
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      inside.current = !!panel.current?.contains(event.target as Node);
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  useEffect(() => {
    if (inside.current && document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
  }, [messages, step, error]);

  return (
    <motion.section
      ref={panel}
      tabIndex={-1}
      aria-label="Ask सारथी"
      className="pv-ask-panel"
      data-dragging={dragging ?? undefined}
      style={{ "--w": `${size.width}px`, "--h": `${size.height}px` } as object}
      initial={{ opacity: 0, y: 24, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.98 }}
      transition={{ duration: 0.3, ease: EASE }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div {...line("left")} />
      <div {...line("top")} />
      <div {...edge("corner")} />
      <header>
        <i aria-hidden>
          <SarthiMark size={27} working={step !== null} />
        </i>
        <h2>
          Ask <span lang="hi">सारथी</span>
        </h2>
        {messages.length ? (
          <button
            type="button"
            className="new"
            title="Starts again and deletes this chat"
            onClick={() => {
              void startNew();
              panel.current?.querySelector("textarea")?.focus({ preventScroll: true });
            }}
          >
            <SquarePen aria-hidden className="size-4" />
            New chat
          </button>
        ) : null}
        <button type="button" aria-label="Close" title="Close" onClick={onClose}>
          <X className="size-[18px]" />
        </button>
      </header>
      <MessageList />
      <div className="pv-ask-bottom">
        {error ? (
          <div role="alert" className="pv-ask-error">
            <p>{error}</p>
            {retry ? (
              <button type="button" onClick={retry}>
                <RotateCw aria-hidden className="size-3.5" strokeWidth={2.2} />
                Try again
              </button>
            ) : null}
          </div>
        ) : null}
        <Composer />
        <p className="pv-ask-foot">
          {status?.free_tier ? "Test version. Only use invented data." : "Ask सारथी can make mistakes."}
          {status && status.left <= 10 && step === null ? ` ${status.left} questions left today.` : ""}
        </p>
      </div>
    </motion.section>
  );
}
