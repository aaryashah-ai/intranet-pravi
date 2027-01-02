"use client";

import { Check, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/cn";
import { moveMenuFocus, useAnchoredPosition, useIsClient, useOutsidePress } from "./popover";
import type { SelectOption } from "./select";
import { EASE, FOCUS_RING, POPOVER_SHADOW, THIN_SCROLLBAR } from "./styles";

interface FilterMenuProps {
  label: string;
  options: SelectOption[];
  value: string[];
  onChange: (value: string[]) => void;
}

/** Filter chip that opens a list of checkboxes. */
export function FilterMenu({ label, options, value, onChange }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const isClient = useIsClient();

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus({ preventScroll: true });
  };
  useAnchoredPosition(open, button, panel, { minWidth: 220 }, value.length);
  useOutsidePress(open, [panel, button], () => close(false));
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      panel.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const active = value.length > 0;
  const names = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  const summary = names.length > 2 ? `${names.length} selected` : names.join(", ");

  return (
    <>
      <div
        className={cn(
          "inline-flex h-9 shrink-0 items-center rounded-[var(--r-control,10px)] transition-[box-shadow,background-color] duration-150",
          active
            ? "bg-background shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]"
            : "border border-dashed border-foreground/20 hover:border-foreground/35",
        )}
      >
        <button
          ref={button}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={active ? `${label}: ${summary}` : `Filter by ${label.toLowerCase()}`}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "inline-flex h-full cursor-pointer items-center gap-1.5 rounded-[var(--r-control,10px)] text-[13.5px] font-medium whitespace-nowrap transition-colors duration-150",
            active ? "pr-1 pl-3 text-foreground" : "px-3 text-foreground/60 hover:text-foreground",
            FOCUS_RING,
          )}
        >
          {active ? null : <Plus aria-hidden className="-ml-0.5 size-3.5" strokeWidth={2} />}
          {label}
          {active ? (
            <>
              <span aria-hidden className="mx-0.5 h-4 w-px bg-foreground/[0.12]" />
              <span className="font-normal text-foreground/70">{summary}</span>
            </>
          ) : null}
        </button>
        {active ? (
          <button
            type="button"
            aria-label={`Clear ${label.toLowerCase()} filter`}
            onClick={() => onChange([])}
            className={cn(
              "mr-1 grid size-7 cursor-pointer place-items-center rounded-[var(--r-item,8px)] text-foreground/45 transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground",
              FOCUS_RING,
            )}
          >
            <X className="size-3.5" strokeWidth={2} />
          </button>
        ) : null}
      </div>
      {isClient
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={panel}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE } }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  onKeyDown={(event) => {
                    if (moveMenuFocus(event)) return;
                    if (event.key === "Escape") event.preventDefault();
                    if (event.key === "Escape" || event.key === "Tab") close(event.key === "Escape");
                  }}
                  className={cn(
                    "fixed z-[1000] overflow-hidden rounded-[var(--r-panel,14px)] bg-(--st-pop) font-sans text-foreground",
                    POPOVER_SHADOW,
                  )}
                >
                  <div
                    role="menu"
                    aria-label={label}
                    className={cn("max-h-[300px] overflow-y-auto p-1.5", THIN_SCROLLBAR)}
                  >
                    {options.map((option) => {
                      const checked = value.includes(option.value);
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={checked}
                          onClick={() =>
                            onChange(
                              checked ? value.filter((v) => v !== option.value) : [...value, option.value],
                            )
                          }
                          className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-[var(--r-item,9px)] px-2.5 text-left text-[13.5px] outline-none hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05]"
                        >
                          <span
                            aria-hidden
                            className={cn(
                              "grid size-4 shrink-0 place-items-center rounded-[4px] transition-[background-color,box-shadow] duration-150",
                              checked
                                ? "bg-foreground"
                                : "shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--foreground)_28%,transparent)]",
                            )}
                          >
                            <Check
                              className={cn(
                                "size-2.5 text-background transition-opacity duration-150",
                                !checked && "opacity-0",
                              )}
                              strokeWidth={3.2}
                            />
                          </span>
                          <span className="min-w-0 flex-1 whitespace-nowrap">{option.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {active ? (
                    <div className="border-t border-foreground/[0.07] p-1.5">
                      <button
                        type="button"
                        onClick={() => onChange([])}
                        className="flex h-8 w-full cursor-pointer items-center justify-center rounded-[var(--r-item,9px)] text-[13px] text-foreground/60 outline-none hover:bg-foreground/[0.05] hover:text-foreground focus-visible:bg-foreground/[0.05]"
                      >
                        Clear Filter
                      </button>
                    </div>
                  ) : null}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}
