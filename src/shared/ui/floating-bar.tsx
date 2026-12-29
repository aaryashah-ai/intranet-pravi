"use client";

import { Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { useApp } from "@/shared/store/app-store";
import { Button } from "./button";
import { useIsClient } from "./popover";
import { EASE, POPOVER_SHADOW } from "./styles";

function FloatingBar({ open, label, className, children }: { open: boolean; label: string; className: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="bar"
          data-floating-bar
          role="region"
          aria-label={label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE } }}
          exit={{ opacity: 0, y: 8, transition: { duration: 0.18, ease: EASE } }}
          className={cn(
            "pointer-events-auto flex h-12 items-center rounded-[var(--r-panel,14px)] bg-(--st-pop) pr-2",
            POPOVER_SHADOW,
            className,
          )}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

type SaveState = "idle" | "dirty" | "saving" | "saved";

/** Tracks unsaved edits. onSave may return a promise, e.g. an API call. */
export function useDraft<T>(saved: T, draft: T, onSave: (draft: T) => void | Promise<void>) {
  const [phase, setPhase] = useState<"idle" | "saving" | "saved">("idle");
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  useEffect(() => {
    if (phase !== "saved") return;
    const timer = window.setTimeout(() => setPhase("idle"), 1400);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const save = useCallback(async () => {
    setPhase("saving");
    try {
      await onSave(draft);
      setPhase("saved");
    } catch {
      setPhase("idle");
    }
  }, [draft, onSave]);

  const state: SaveState = phase !== "idle" ? phase : dirty ? "dirty" : "idle";
  return { state, save };
}

interface SaveBarProps {
  state: SaveState;
  /** Number of fields that must be fixed first. */
  invalid: number;
  /** What an invalid field is called, e.g. "question". */
  noun: string;
  onSave: () => void;
  onDiscard: () => void;
}

/** Bar that appears when there are unsaved changes. Ctrl+S or ⌘S also saves. */
export function SaveBar({ state, invalid, noun, onSave, onDiscard }: SaveBarProps) {
  const { setUnsaved } = useApp();
  const isMac = useIsClient() && /Mac|iPhone|iPad/.test(navigator.userAgent);

  useEffect(() => {
    if (state !== "dirty") return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      if (!invalid) onSave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, invalid, onSave]);

  const isDirty = state === "dirty";
  useEffect(() => {
    setUnsaved(isDirty);
    return () => setUnsaved(false);
  }, [isDirty, setUnsaved]);

  const message =
    state === "saved"
      ? "Changes saved"
      : state === "saving"
        ? "Saving changes"
        : invalid > 0
          ? `Fix ${invalid} ${noun}${invalid === 1 ? "" : "s"} to save`
          : "You have unsaved changes";

  return (
    <div className="pointer-events-none sticky bottom-0 z-20 flex justify-center pt-6 pb-5 max-lg:bottom-[84px] max-lg:pb-2">
      <FloatingBar open={state !== "idle"} label="Unsaved changes" className="w-full max-w-[520px] gap-3 pl-4">
        <span
          aria-live="polite"
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 truncate text-[13.5px]",
            invalid > 0 && state === "dirty" ? "text-(--st-danger)" : "text-foreground/75",
          )}
        >
          {state === "saved" ? <Check aria-hidden className="size-4 shrink-0" strokeWidth={2.2} /> : null}
          {message}
        </span>
        <div
          className={cn(
            "flex items-center gap-1.5 transition-opacity duration-200",
            state === "saved" && "pointer-events-none opacity-0",
          )}
        >
          <Button variant="ghost" onClick={onDiscard} disabled={state === "saving"}>
            Discard
          </Button>
          <Button variant="primary" onClick={onSave} busy={state === "saving"} disabled={invalid > 0}>
            Save<span className="hidden text-background/55 sm:inline">{isMac ? "⌘S" : "Ctrl+S"}</span>
          </Button>
        </div>
      </FloatingBar>
    </div>
  );
}
