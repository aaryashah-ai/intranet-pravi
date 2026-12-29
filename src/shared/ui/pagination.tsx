import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/shared/lib/cn";
import { FOCUS_RING } from "./styles";

export function paginate<T>(rows: T[], page: number, pageSize: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((current - 1) * pageSize, current * pageSize), page: current, pages };
}

interface PaginationProps {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pages, onPageChange }: PaginationProps) {
  const arrow = (label: string, target: number, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      aria-label={label}
      disabled={target < 1 || target > pages}
      onClick={() => onPageChange(target)}
      className={cn(
        "grid size-8 cursor-pointer place-items-center rounded-[var(--r-item,9px)] text-foreground/70 transition-[background-color,color,opacity,transform] duration-150 hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.96] disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:active:scale-100",
        FOCUS_RING,
      )}
    >
      <Icon className="size-4" strokeWidth={2} />
    </button>
  );
  return (
    <div className="flex items-center gap-3 sm:gap-5">
      <span className="text-right whitespace-nowrap text-foreground/70 tabular-nums" aria-live="polite">
        Page {page} of {pages}
      </span>
      <div className="flex items-center gap-1">
        {arrow("Previous page", page - 1, ChevronLeft)}
        {arrow("Next page", page + 1, ChevronRight)}
      </div>
    </div>
  );
}
