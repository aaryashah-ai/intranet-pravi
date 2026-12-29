"use client";

import { motion } from "motion/react";
import { useId, useRef, type KeyboardEvent } from "react";
import { cn } from "@/shared/lib/cn";
import { FOCUS_RING } from "./styles";

export interface PillOption {
  value: string;
  label: string;
  count?: number;
}

interface PillGroupProps {
  label: string;
  value: string;
  options: PillOption[];
  onChange: (value: string) => void;
  /** "tabs" switches a view, "radio" picks a value. */
  as?: "tabs" | "radio";
}

/** Row of choices with a sliding highlight. */
export function PillGroup({ label, value, options, onChange, as = "radio" }: PillGroupProps) {
  const id = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const isTabs = as === "tabs";

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (options.findIndex((o) => o.value === value) + step + options.length) % options.length;
    onChange(options[next].value);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role={isTabs ? "tablist" : "radiogroup"}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        "inline-flex max-w-full rounded-[var(--r-control,10px)] bg-foreground/[0.05]",
        isTabs
          ? "gap-0.5 overflow-x-auto p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          : "p-0.5",
      )}
    >
      {options.map((option, i) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role={isTabs ? "tab" : "radio"}
            aria-selected={isTabs ? selected : undefined}
            aria-checked={isTabs ? undefined : selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative h-8 cursor-pointer rounded-[var(--r-item,8px)] px-3 font-medium whitespace-nowrap",
              isTabs
                ? "flex shrink-0 items-center text-[13.5px] transition-colors duration-300"
                : "min-w-0 text-[13px] tabular-nums transition-colors duration-200",
              selected ? "text-foreground" : "text-foreground/55 hover:text-foreground/85",
              FOCUS_RING,
            )}
          >
            {selected ? (
              <motion.span
                layoutId={`${id}-pill`}
                transition={{ type: "spring", bounce: 0, duration: 0.42 }}
                className="absolute inset-0 rounded-[var(--r-item,8px)] bg-(--st-pop) shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.06)]"
              />
            ) : null}
            <span className={cn("relative z-10", isTabs && "flex items-center gap-1.5")}>
              {option.label}
              {option.count === undefined ? null : (
                <span
                  className={cn(
                    "tabular-nums transition-colors duration-300",
                    selected ? "text-foreground/45" : "text-foreground/35",
                  )}
                >
                  {option.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
