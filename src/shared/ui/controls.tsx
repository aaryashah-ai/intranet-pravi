"use client";

import { Check, Minus } from "lucide-react";
import type { MouseEvent } from "react";
import { cn } from "@/shared/lib/cn";
import { FOCUS_RING } from "./styles";

const EMPTY_BOX =
  "shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--foreground)_28%,transparent)] hover:shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--foreground)_50%,transparent)]";

interface CheckboxProps {
  checked: boolean | "mixed";
  onChange: (checked: boolean, event: MouseEvent) => void;
  label: string;
  /** Reason it cannot be changed, shown on hover. */
  locked?: string;
}

export function Checkbox({ checked, onChange, label, locked }: CheckboxProps) {
  const icon = "absolute size-3 text-white transition-[opacity,scale] duration-150";
  const shown = (on: boolean) => (on ? "scale-100 opacity-100" : "scale-75 opacity-0");
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      aria-disabled={!!locked || undefined}
      title={locked}
      onClick={(event) => {
        if (!locked) onChange(checked !== true, event);
      }}
      onMouseDown={(event) => {
        if (event.shiftKey) event.preventDefault();
      }}
      className={cn(
        "relative grid size-[18px] shrink-0 place-items-center transition-[background-color,box-shadow,opacity] duration-150",
        checked === false ? EMPTY_BOX : locked ? "bg-foreground/30" : "bg-(--blue)",
        locked ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        FOCUS_RING,
      )}
    >
      <Check aria-hidden className={cn(icon, shown(checked === true))} strokeWidth={3} />
      <Minus aria-hidden className={cn(icon, shown(checked === "mixed"))} strokeWidth={3} />
    </button>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-[34px] shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200",
        checked ? "bg-foreground" : "bg-foreground/[0.16]",
        FOCUS_RING,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute left-0.5 size-4 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-[translate,background-color] duration-200 ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none",
          checked ? "translate-x-[14px] bg-background" : "translate-x-0 bg-white",
        )}
      />
    </button>
  );
}
