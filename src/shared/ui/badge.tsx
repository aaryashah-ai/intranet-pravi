import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

const TONES = {
  warning: "[--badge:#a8620f]",
  danger: "[--badge:#c23b33]",
  neutral: "[--badge:color-mix(in_oklab,var(--foreground)_65%,transparent)]",
};

interface BadgeProps {
  tone: keyof typeof TONES;
  icon?: ReactNode;
  children: ReactNode;
}

/** Coloured status label with an optional icon. */
export function Badge({ tone, icon, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1 rounded-[6px] pr-2 pl-1.5 text-[12px] leading-none font-medium whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0",
        "bg-[color-mix(in_oklab,var(--badge)_12%,transparent)] text-(--badge)",
        TONES[tone],
      )}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
