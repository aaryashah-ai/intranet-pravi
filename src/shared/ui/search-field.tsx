"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/shared/lib/cn";
import { FOCUS_RING } from "./styles";

interface SearchFieldProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

/** Search box. Press / anywhere on the page to jump to it. */
export function SearchField({ label, placeholder, value, onChange, className }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as Element | null)?.closest?.("input, textarea, select, [contenteditable=true]");
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || typing || !input.current) return;
      const box = input.current.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) return;
      event.preventDefault();
      input.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <label
      className={cn(
        "group relative flex h-9 items-center rounded-[var(--r-control,10px)] border border-foreground/[0.12] bg-background transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 focus-within:border-foreground/40 focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--foreground)_10%,transparent)]",
        className,
      )}
    >
      <Search aria-hidden className="ml-3 size-4 shrink-0 text-foreground/40" strokeWidth={1.8} />
      <input
        ref={input}
        type="search"
        value={value}
        aria-label={label}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onChange("");
          }
        }}
        className="h-full min-w-0 flex-1 bg-transparent px-2 text-[14px] text-foreground outline-none placeholder:text-foreground/40 [&::-webkit-search-cancel-button]:hidden"
      />
      <span className="mr-2 grid size-5 shrink-0 place-items-center">
        <kbd
          aria-hidden
          className={cn(
            "col-start-1 row-start-1 grid size-5 place-items-center rounded-[5px] font-sans text-[11.5px] text-foreground/45 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--foreground)_14%,transparent)] transition-opacity duration-150 group-focus-within:opacity-0 [@media(pointer:coarse)]:hidden",
            value && "opacity-0",
          )}
        >
          /
        </kbd>
        <button
          type="button"
          aria-label="Clear search"
          tabIndex={value ? 0 : -1}
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          className={cn(
            "col-start-1 row-start-1 grid size-5 cursor-pointer place-items-center rounded-[5px] text-foreground/45 transition-opacity duration-150 hover:bg-foreground/[0.06] hover:text-foreground",
            value ? "opacity-100" : "pointer-events-none opacity-0",
            FOCUS_RING,
          )}
        >
          <X className="size-3.5" strokeWidth={2} />
        </button>
      </span>
    </label>
  );
}
