"use client";

import { useEffect, type ComponentProps, type MouseEvent } from "react";
import { cn } from "@/shared/lib/cn";
import { useGroup, useWork } from "./one-at-a-time";
import { FOCUS_RING } from "./styles";

const VARIANTS = {
  primary: "bg-foreground text-background hover:bg-foreground/90 disabled:opacity-40",
  secondary:
    "bg-white text-foreground shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)] hover:bg-foreground/[0.04] disabled:opacity-50",
  ghost: "text-foreground/65 hover:bg-foreground/[0.05] hover:text-foreground disabled:opacity-50",
  destructive: "bg-(--st-danger) text-white hover:bg-[color-mix(in_oklab,var(--st-danger)_88%,black)] disabled:opacity-40",
  danger:
    "bg-white text-(--st-danger) shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--st-danger)_35%,transparent)] hover:bg-[color-mix(in_oklab,var(--st-danger)_6%,transparent)] disabled:opacity-50",
};

export interface ButtonProps extends Omit<ComponentProps<"button">, "onClick"> {
  /** Return the promise of what it starts: the button then shows a spinner and cannot be pressed again until it ends. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown;
  variant?: keyof typeof VARIANTS;
  /** Shows a spinner and blocks clicks. For work that did not start with a click on this button. */
  busy?: boolean;
}

export function Button({ variant = "secondary", busy = false, className, children, disabled, onClick, ...props }: ButtonProps) {
  const { working, blocked, track } = useWork();
  const start = useGroup()?.start;
  useEffect(() => (busy ? start?.() : undefined), [busy, start]);
  const spinning = busy || working;
  return (
    <button
      type="button"
      {...props}
      onClick={(event) => track(onClick?.(event))}
      aria-busy={spinning || undefined}
      disabled={disabled || busy || blocked}
      className={cn(
        "relative inline-grid h-9 shrink-0 cursor-pointer place-items-center rounded-[var(--r-control,10px)] px-3.5 text-[13.5px] font-medium whitespace-nowrap transition-[transform,background-color,box-shadow,color,opacity] duration-150 active:scale-[0.98] disabled:cursor-default disabled:active:scale-100",
        VARIANTS[variant],
        // pale only when it cannot be used, not while it is working
        spinning && "opacity-100!",
        FOCUS_RING,
        className,
      )}
    >
      <span
        className={cn(
          "col-start-1 row-start-1 inline-flex items-center gap-2 transition-opacity duration-150",
          spinning && "opacity-0",
        )}
      >
        {children}
      </span>
      {spinning ? (
        <span
          aria-hidden
          className="col-start-1 row-start-1 inline-block size-3.5 animate-spin rounded-full border-[1.5px] border-current/25 border-t-current motion-reduce:animate-none"
        />
      ) : null}
    </button>
  );
}
