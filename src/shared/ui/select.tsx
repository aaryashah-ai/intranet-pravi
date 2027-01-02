"use client";

import { Check, ChevronDown, Search } from "lucide-react";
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
  /** Puts a search box above the options. */
  search?: string;
}

export const toOptions = (values: readonly string[]): SelectOption[] => values.map((v) => ({ value: v, label: v }));

/** Dropdown with keyboard support. */
export function Select({ id, label, value, options: all, onChange, search }: SelectProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const isClient = useIsClient();
  const selected = all.find((o) => o.value === value);
  const words = query.trim().toLowerCase();
  const options = words ? all.filter((o) => o.label.toLowerCase().includes(words)) : all;

  const show = () => {
    setQuery("");
    setActive(
      Math.max(
        0,
        all.findIndex((o) => o.value === value),
      ),
    );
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
    const frame = requestAnimationFrame(() => (input.current ?? panel.current)?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (open) panel.current?.querySelector("[data-active=true]")?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const onPanelKey = (event: KeyboardEvent) => {
    const target = {
      ArrowDown: (active + 1) % options.length,
      ArrowUp: (active - 1 + options.length) % options.length,
      // in the search box these move the cursor
      ...(search ? {} : { Home: 0, End: options.length - 1 }),
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      if (options.length) setActive(target);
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
        className={cn(inputClass(), "flex cursor-pointer items-center gap-2 text-left aria-expanded:border-foreground/60")}
      >
        <span {...(selected?.isPerson ? withInitials(selected.label) : {})} className="min-w-0 flex-1 truncate">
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
                  {search ? (
                    <label className="flex h-11 items-center gap-2 border-b border-foreground/[0.08] px-3.5">
                      <Search aria-hidden className="size-4 shrink-0 text-foreground/40" strokeWidth={1.8} />
                      <input
                        ref={input}
                        type="text"
                        role="combobox"
                        aria-expanded
                        aria-controls={listId}
                        aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
                        aria-label={`${search}: ${label}`}
                        placeholder={search}
                        value={query}
                        onChange={(event) => {
                          setQuery(event.target.value);
                          setActive(0);
                        }}
                        className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none! placeholder:text-foreground/40"
                      />
                    </label>
                  ) : null}
                  <div
                    id={listId}
                    role="listbox"
                    aria-label={label}
                    aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
                    className={cn("relative max-h-[264px] overflow-y-auto p-1.5", THIN_SCROLLBAR)}
                  >
                    {options.length ? null : <p className="px-2.5 py-2 text-[13.5px] text-foreground/55">Nobody found.</p>}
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
                          className={cn("size-4 shrink-0", option.value === value ? "text-foreground/75" : "text-transparent")}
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
export function SelectField({ hint, required, error, ...props }: Omit<SelectProps, "id"> & { hint?: string; required?: boolean; error?: string }) {
  return (
    <Field label={props.label} hint={hint} required={required} error={error}>
      {(id) => <Select id={id} {...props} />}
    </Field>
  );
}
