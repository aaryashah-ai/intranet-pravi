"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/cn";
import { Button, type ButtonProps } from "./button";
import { useWork } from "./one-at-a-time";
import { moveMenuFocus, useAnchoredPosition, useIsClient, useOutsidePress } from "./popover";
import { EASE, POPOVER_SHADOW } from "./styles";

export interface MenuItem {
  label: string;
  /** May return the promise of what it starts, so the button shows that it is working. */
  onClick: () => unknown;
}

interface MenuButtonProps extends Pick<ButtonProps, "variant" | "className"> {
  /** Read out for the button, which usually shows only an icon. */
  label: string;
  items: MenuItem[];
  children: ReactNode;
}

/** Button that opens a short list of further actions. */
export function MenuButton({ label, items, variant, className, children }: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const isClient = useIsClient();
  const { working, track } = useWork();
  useAnchoredPosition(open, button, panel, { minWidth: 190, alignEnd: true });
  useOutsidePress(open, [button, panel], () => setOpen(false));
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <Button
        ref={button}
        variant={variant}
        busy={working}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((o) => !o);
        }}
        className={cn("px-2.5", className)}
      >
        {children}
      </Button>
      {isClient
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={panel}
                  role="menu"
                  aria-label={label}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE } }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  onKeyDown={(event) => {
                    if (moveMenuFocus(event)) return;
                    if (event.key !== "Escape" && event.key !== "Tab") return;
                    if (event.key === "Escape") event.preventDefault();
                    setOpen(false);
                    button.current?.focus({ preventScroll: true });
                  }}
                  className={cn("fixed z-[1000] rounded-[12px] bg-(--st-pop) p-1.5 font-sans text-foreground", POPOVER_SHADOW)}
                >
                  {items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpen(false);
                        track(item.onClick());
                      }}
                      className="flex h-10 w-full cursor-pointer items-center rounded-[8px] px-3 text-left text-[13.5px] whitespace-nowrap outline-none hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05]"
                    >
                      {item.label}
                    </button>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}
