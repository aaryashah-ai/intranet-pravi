"use client";

import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/cn";
import { withInitials } from "@/shared/lib/format";
import { Field, inputClass } from "./field";
import { useAnchoredPosition, useIsClient, useOutsidePress } from "./popover";
import { EASE, POPOVER_SHADOW, THIN_SCROLLBAR } from "./styles";

export interface SelectOption {
  value: string;
  label: string;
  /** Label is a person's name, so show their initials when picked. */
  isPerson?: boolean;
}

interface SelectProps {
  id?: string;
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
}

export const toOptions = (values: readonly string[]): SelectOption[] => values.map((v) => ({ value: v, label: v }));

/** Dropdown with keyboard support. */
export function Select({ id, label, value, options, onChange }: SelectProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listId = useId();
  const isClient = useIsClient();
  const selected = options.find((o) => o.value === value);

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  };
  const pick = (option: SelectOption) => {
    onChange(option.value);
    close();
  };

  useAnchoredPosition(open, trigger, panel, { minWidth: 240, matchAnchor: true }, options.length);
  useOutsidePress(open, [panel, trigger], () => close(false));

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (open) panel.current?.querySelector("[data-active=true]")?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const onPanelKey = (event: KeyboardEvent) => {
    const target = {
      ArrowDown: (active + 1) % options.length,
      ArrowUp: (active - 1 + options.length) % options.length,
      Home: 0,
      End: options.length - 1,
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      setActive(target);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (options[active]) pick(options[active]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      close(false);
    }
  };

  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected?.label ?? "None"}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            show();
          }
        }}
        className={cn(
          inputClass(),
          "flex cursor-pointer items-center gap-2 text-left aria-expanded:border-foreground/40",
        )}
      >
        <span
          {...(selected?.isPerson ? withInitials(selected.label) : {})}
          className="min-w-0 flex-1 truncate"
        >
          {selected?.label ?? "Choose…"}
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-foreground/45" strokeWidth={1.8} />
      </button>
      {isClient
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={panel}
                  tabIndex={-1}
                  onKeyDown={onPanelKey}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE } }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  className={cn(
                    "fixed z-[1000] overflow-hidden rounded-[var(--r-panel,14px)] bg-(--st-pop) font-sans text-foreground outline-none",
                    POPOVER_SHADOW,
                  )}
                >
                  <div
                    role="listbox"
                    aria-label={label}
                    aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
                    className={cn("relative max-h-[264px] overflow-y-auto p-1.5", THIN_SCROLLBAR)}
                  >
                    {options.map((option, i) => (
                      <div
                        key={option.value}
                        id={`${listId}-${i}`}
                        role="option"
                        aria-selected={option.value === value}
                        data-active={i === active}
                        onPointerMove={() => setActive(i)}
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => pick(option)}
                        className="flex h-9 cursor-pointer items-center gap-2.5 rounded-[var(--r-item,9px)] px-2.5 text-[13.5px] data-[active=true]:bg-foreground/[0.055]"
                      >
                        <span className="min-w-0 flex-1 truncate">{option.label}</span>
                        <Check
                          aria-hidden
                          className={cn(
                            "size-4 shrink-0",
                            option.value === value ? "text-foreground/75" : "text-transparent",
                          )}
                          strokeWidth={2}
                        />
                      </div>
                    ))}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}

/** Select with its label above it. */
export function SelectField({ hint, ...props }: Omit<SelectProps, "id"> & { hint?: string }) {
  return (
    <Field label={props.label} hint={hint}>
      {(id) => <Select id={id} {...props} />}
    </Field>
  );
}
