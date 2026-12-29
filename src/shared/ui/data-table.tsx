"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { Checkbox } from "./controls";
import { FOCUS_RING } from "./styles";

/** Table widths at which a column appears. */
const SHOW_FROM = {
  "2xl": { px: 672, className: "hidden @2xl/table:table-cell" },
  "3xl": { px: 768, className: "hidden @3xl/table:table-cell" },
  "4xl": { px: 896, className: "hidden @4xl/table:table-cell" },
};

const CHECKBOX_COLUMN = 44;

export interface Column<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Makes the header clickable. */
  sortValue?: (row: T) => string | number;
  title?: (row: T) => string | undefined;
  width?: number;
  minWidth?: number;
  showFrom?: keyof typeof SHOW_FROM;
}

export interface SortState {
  id: string;
  desc: boolean;
}

export function sortRows<T>(rows: T[], columns: Column<T>[], sort: SortState | null) {
  const read = columns.find((c) => c.id === sort?.id)?.sortValue;
  if (!sort || !read) return rows;
  const direction = sort.desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = read(a);
    const y = read(b);
    return typeof x === "number" && typeof y === "number"
      ? (x - y) * direction
      : String(x).localeCompare(String(y), undefined, { sensitivity: "base" }) * direction;
  });
}

interface DataTableProps<T> {
  label: string;
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Read out for the row's checkbox. */
  rowName?: (row: T) => string;
  sort: SortState | null;
  onSortChange: (sort: SortState) => void;
  /** Pass both to show checkboxes. Shift-click selects a range. */
  selected?: Set<string>;
  onSelectedChange?: (selected: Set<string>) => void;
  onRowClick: (row: T) => void;
  activeRowId?: string | null;
  empty: ReactNode;
  footer?: ReactNode;
}

export function DataTable<T>({
  label,
  columns,
  rows,
  getRowId,
  rowName,
  sort,
  onSortChange,
  selected,
  onSelectedChange,
  onRowClick,
  activeRowId,
  empty,
  footer,
}: DataTableProps<T>) {
  const wrapper = useRef<HTMLDivElement>(null);
  const lastPicked = useRef<string | null>(null);
  const [width, setWidth] = useState(0);
  const [scrolled, setScrolled] = useState(0);

  useEffect(() => {
    if (!wrapper.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(wrapper.current);
    return () => observer.disconnect();
  }, []);

  const selectable = !!(selected && onSelectedChange);
  const ids = rows.map(getRowId);
  const pickedCount = ids.filter((id) => selected?.has(id)).length;
  const allPicked = pickedCount === 0 ? false : pickedCount === ids.length || "mixed";

  // the table scrolls sideways when its visible columns need more room than there is
  const visible = columns.filter((c) => !c.showFrom || width >= SHOW_FROM[c.showFrom].px);
  const needed =
    (selectable ? CHECKBOX_COLUMN : 0) + visible.reduce((sum, c) => sum + (c.width ?? c.minWidth ?? 120), 0);
  const overflows = width > 0 && needed > width;

  const pickRow = (id: string, on: boolean, event: MouseEvent) => {
    if (!selected || !onSelectedChange) return;
    const from = lastPicked.current ? ids.indexOf(lastPicked.current) : -1;
    const to = ids.indexOf(id);
    const range = event.shiftKey && from !== -1 ? ids.slice(Math.min(from, to), Math.max(from, to) + 1) : [id];
    const next = new Set(selected);
    range.forEach((x) => (on ? next.add(x) : next.delete(x)));
    lastPicked.current = id;
    onSelectedChange(next);
  };

  const pickPage = (on: boolean) => {
    if (!selected || !onSelectedChange) return;
    const next = new Set(selected);
    ids.forEach((x) => (on ? next.add(x) : next.delete(x)));
    lastPicked.current = null;
    onSelectedChange(next);
  };

  const cellClass = (column: Column<T>, i: number) =>
    cn(
      "px-3 text-left",
      !selectable && i === 0 && "pl-5",
      i === columns.length - 1 && "pr-4",
      column.showFrom && SHOW_FROM[column.showFrom].className,
    );

  const edge = (side: "left" | "right", shown: boolean) => (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-y-0 w-6 transition-opacity duration-200",
        side === "left"
          ? "left-0 bg-[linear-gradient(to_right,rgba(0,0,0,0.07),transparent)]"
          : "right-0 bg-[linear-gradient(to_left,rgba(0,0,0,0.07),transparent)]",
        shown ? "opacity-100" : "opacity-0",
      )}
    />
  );

  return (
    <div
      ref={wrapper}
      className="@container/table overflow-hidden rounded-[var(--r-panel,14px)] border border-foreground/[0.09]"
    >
      <div className="relative">
        <div
          onScroll={(event) => setScrolled(event.currentTarget.scrollLeft)}
          className="overflow-x-auto overflow-y-hidden [scrollbar-color:color-mix(in_oklab,var(--foreground)_20%,transparent)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/20 [&::-webkit-scrollbar-track]:bg-transparent"
        >
          <table
            aria-label={label}
            style={overflows ? { minWidth: needed } : undefined}
            className="w-full table-fixed border-separate border-spacing-0 text-[13.5px]"
          >
            <thead>
              <tr className="[&>th]:h-10 [&>th]:border-b [&>th]:border-foreground/[0.08] [&>th]:bg-foreground/[0.035] [&>th]:text-[12.5px] [&>th]:font-medium [&>th]:whitespace-nowrap [&>th]:text-foreground/55">
                {selectable ? (
                  <th scope="col" style={{ width: CHECKBOX_COLUMN }} className="relative p-0 text-left">
                    <TickArea onToggle={() => pickPage(allPicked !== true)}>
                    <Checkbox
                      checked={allPicked}
                      onChange={pickPage}
                      label={allPicked === true ? "Deselect the rows on this page" : "Select the rows on this page"}
                    />
                    </TickArea>
                  </th>
                ) : null}
                {columns.map((column, i) => {
                  const sorted = sort?.id === column.id ? (sort.desc ? "desc" : "asc") : null;
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      aria-sort={sorted ? (sorted === "desc" ? "descending" : "ascending") : undefined}
                      style={column.width ? { width: column.width } : undefined}
                      className={cellClass(column, i)}
                    >
                      {column.sortValue ? (
                        <SortButton
                          label={column.header}
                          sorted={sorted}
                          onClick={() => onSortChange({ id: column.id, desc: sorted !== "desc" })}
                        />
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={visible.length + (selectable ? 1 : 0)} className="px-5 py-10 text-center">
                    {empty}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const id = getRowId(row);
                  const picked = selected?.has(id) ?? false;
                  const active = activeRowId === id;
                  return (
                    <tr
                      key={id}
                      aria-selected={selectable ? picked : undefined}
                      aria-current={active ? "true" : undefined}
                      onClick={(event) => {
                        if (!(event.target as Element).closest("[data-tick]")) onRowClick(row);
                      }}
                      className={cn(
                        "cursor-pointer transition-colors duration-150 [&:not(:last-child)>td]:border-b [&>td]:border-foreground/[0.06]",
                        picked || active ? "bg-foreground/[0.045]" : "hover:bg-foreground/[0.02]",
                        active && "[&>td:first-child]:shadow-[inset_2px_0_0_var(--foreground)]",
                      )}
                    >
                      {selectable ? (
                        <td data-tick className="relative h-11 p-0 align-middle">
                          <TickArea onToggle={(event) => pickRow(id, !picked, event)}>
                          <Checkbox
                            checked={picked}
                            onChange={(on, event) => pickRow(id, on, event)}
                            label={`Select ${rowName?.(row) ?? `row ${id}`}`}
                          />
                          </TickArea>
                        </td>
                      ) : null}
                      {columns.map((column, i) => (
                        <td
                          key={column.id}
                          title={column.title?.(row)}
                          className={cn(
                            "h-11 py-2.5 align-middle leading-5 whitespace-nowrap",
                            cellClass(column, i),
                          )}
                        >
                          {column.cell(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {edge("left", overflows && scrolled > 1)}
        {edge("right", overflows && scrolled + width < needed - 1)}
      </div>
      {footer ? (
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-foreground/[0.07] px-4 py-2 text-[13px] text-foreground/55">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

/** Fills the whole cell around a tick box, so that all of it works as the box. */
function TickArea({ onToggle, children }: { onToggle: (event: MouseEvent) => void; children: ReactNode }) {
  return (
    <div
      className="absolute inset-0 flex cursor-pointer items-center pr-1 pl-4"
      onClick={(event) => {
        if (!(event.target as Element).closest("[role=checkbox]")) onToggle(event);
      }}
      onMouseDown={(event) => {
        if (event.shiftKey) event.preventDefault();
      }}
    >
      {children}
    </div>
  );
}

interface SortButtonProps {
  label: string;
  sorted: "asc" | "desc" | null;
  onClick: () => void;
}

function SortButton({ label, sorted, onClick }: SortButtonProps) {
  const Icon = sorted === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group -mx-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-[7px] px-1.5 transition-colors duration-150 hover:text-foreground",
        sorted && "text-foreground",
        FOCUS_RING,
      )}
    >
      {label}
      <Icon
        aria-hidden
        className={cn(
          "size-3.5 transition-opacity duration-150",
          sorted ? "opacity-70" : "opacity-0 group-hover:opacity-35",
        )}
        strokeWidth={2}
      />
    </button>
  );
}
