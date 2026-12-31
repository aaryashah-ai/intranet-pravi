"use client";

import { Maximize2, Minimize2, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/shared/ui/button";
import { EASE } from "@/shared/ui/styles";

/** Widths in percent of the window. */
const SMALL = 40;
const NORMAL = 62;
const LARGE = 94;
const STEP = 4;
const SAVED_AS = "pravi.candidate-panel-width";
/** The width to go back to after full size. */
const BEFORE = "pravi.candidate-panel-width-before";

const clamp = (width: number) => Math.min(LARGE, Math.max(SMALL, width));
const savedWidth = (key: string) => clamp(Number(window.localStorage.getItem(key)) || NORMAL);

/** A press on any of these is meant for that thing, so the panel stays. A table row opens the next person. */
const KEEPS_PANEL =
  "a, button, input, select, textarea, label, tbody tr, [data-tick], .pv-toasts, [role=button], [role=tab], [role=checkbox], .pv-ask";
/** Open over the page: the first press outside closes these and leaves the panel. */
const POPUPS = "[role=dialog], [role=listbox], [role=menu]";

interface SidePanelProps {
  label: string;
  onClose: () => void;
  /** Shown on the left of the size and close buttons. */
  top?: ReactNode;
  children: ReactNode;
}

/**
 * Slides in from the right, over the page. The line on its left edge makes it wider or narrower,
 * and the width is remembered. The page beside it stays usable, and a press on empty space there
 * closes the panel. On phones it fills the screen.
 */
export function SidePanel({ label, onClose, top, children }: SidePanelProps) {
  const panel = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(() => savedWidth(SAVED_AS));
  const [dragging, setDragging] = useState(false);
  const isLarge = width >= LARGE;

  const resize = (next: number) => {
    setWidth(clamp(next));
    window.localStorage.setItem(SAVED_AS, String(clamp(next)));
  };
  const rememberWidth = () => {
    if (!isLarge) window.localStorage.setItem(BEFORE, String(width));
  };
  /** Full size, and from there back to the width it had. */
  const toggleSize = () => {
    rememberWidth();
    const before = savedWidth(BEFORE);
    resize(isLarge ? (before < LARGE ? before : NORMAL) : LARGE);
  };

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  // first in line, so that Escape closes only the pop-up when one is open over the panel
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      // Ask Sarthi closes itself
      if ((event.target as Element).closest?.(".pv-ask-panel")) return;
      if (event.key === "Escape" && !document.querySelector(POPUPS)) onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  // judged when the press starts, while a pop-up that this press closes is still there
  useEffect(() => {
    let outside = false;
    const onPress = (event: globalThis.PointerEvent) => {
      const target = event.target as Element;
      outside =
        !panel.current?.contains(target) &&
        !panel.current?.querySelector("[data-keep-open]") &&
        !target.closest(KEEPS_PANEL) &&
        !document.querySelector(POPUPS);
    };
    // a click, not the press alone, so that the scrollbar and selecting text leave the panel open
    const onClick = () => {
      if (outside && !window.getSelection()?.toString()) onClose();
      outside = false;
    };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("click", onClick, true);
    };
  }, [onClose]);

  const onDrag = (event: PointerEvent) => {
    if (dragging) resize(((window.innerWidth - event.clientX) / window.innerWidth) * 100);
  };
  const onLineKey = (event: KeyboardEvent) => {
    const next = { ArrowLeft: width + STEP, ArrowRight: width - STEP, Home: SMALL, End: LARGE }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    rememberWidth();
    resize(next);
  };

  return createPortal(
    <motion.aside
      ref={panel}
      tabIndex={-1}
      aria-label={label}
      data-dragging={dragging || undefined}
      className="pv-side"
      style={{ "--side": `${width}vw` } as object}
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ duration: 0.32, ease: EASE }}
    >
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Panel width"
        aria-valuemin={SMALL}
        aria-valuemax={LARGE}
        aria-valuenow={Math.round(width)}
        title="Drag to resize"
        className="line"
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          rememberWidth();
          setDragging(true);
        }}
        onPointerMove={onDrag}
        onLostPointerCapture={() => setDragging(false)}
        onDoubleClick={toggleSize}
        onKeyDown={onLineKey}
      />
      <div className="bar">
        <div className="min-w-0 flex-1">{top}</div>
        <Button
          variant="ghost"
          aria-label={isLarge ? "Back to the previous size" : "Full size"}
          title={isLarge ? "Back to the previous size" : "Full size"}
          onClick={toggleSize}
          className="px-2 max-md:hidden!"
        >
          {isLarge ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </Button>
        <Button variant="ghost" aria-label="Close" onClick={onClose} className="px-2">
          <X className="size-4" />
        </Button>
      </div>
      {children}
    </motion.aside>,
    document.getElementById("root") ?? document.body,
  );
}
