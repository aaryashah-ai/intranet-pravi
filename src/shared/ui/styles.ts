/** Class strings and motion values shared by the UI components. */
export const EASE = [0.16, 1, 0.3, 1] as const;

export const FOCUS_RING =
  "outline-none focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_oklab,var(--foreground)_14%,transparent)]";

export const POPOVER_SHADOW =
  "shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_2px_4px_rgba(0,0,0,0.04),0_18px_40px_-14px_rgba(0,0,0,0.22)]";

export const THIN_SCROLLBAR =
  "[@supports(-moz-appearance:none)]:[scrollbar-width:thin] [@supports(-moz-appearance:none)]:[scrollbar-color:color-mix(in_oklab,var(--foreground)_20%,transparent)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-button]:hidden [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/20";

export const CARD = "rounded-[14px] border border-foreground/[0.09]";
export const MUTED = "text-foreground/55";
