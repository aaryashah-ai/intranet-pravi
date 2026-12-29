import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/** Small grey label. */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-[6px] bg-foreground/[0.06] px-1.5 text-[11.5px] font-medium whitespace-nowrap text-foreground/65",
        className,
      )}
    >
      {children}
    </span>
  );
}
