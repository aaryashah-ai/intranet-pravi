"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/cn";
import { DATE_LIMITS, isDay, readDay, showDay, type DayRange } from "@/shared/lib/days";
import { addDays, today } from "@/shared/lib/format";
import { longDay, monthName, monthOf, shiftMonth, WEEKDAYS, weeksOf } from "@/shared/lib/month";
import { Field, inputClass } from "./field";
import { useAnchoredPosition, useIsClient, useOutsidePress } from "./popover";

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));

interface DateFieldProps extends DayRange {
  label: string;
  /** "2027-01-14", or what was typed when that is not a date yet. */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  /** The day the calendar opens on when there is no date yet. */
  opensOn?: string;
  /** Opens on the years first, for days long ago. */
  yearFirst?: boolean;
  /** Can be left empty. */
  optional?: boolean;
  /** Marked as a field that has to be filled in. */
  required?: boolean;
  /** Somebody tried to go on, so an error is shown even for a box that was never visited. */
  insist?: boolean;
}

/** A date that can be typed as dd/mm/yyyy or picked from a calendar. Days outside min and max cannot be picked. */
export function DateField({ label, value, onChange, hint, error, opensOn, yearFirst = false, optional = false, required, insist, min, max }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const shown = isDay(value) ? showDay(value) : value;
  // not while the date is still being typed, unless the form was sent on like this
  const problem = insist || left || isDay(value) ? error : undefined;

  const close = (refocus: boolean) => {
    setOpen(false);
    setLeft(true);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  };

  return (
    <Field label={label} hint={problem ? undefined : hint} error={problem} required={required}>
      {(id) => (
        <div ref={box} className="relative">
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            placeholder="dd/mm/yyyy"
            className={cn(inputClass(!!problem), "pr-11 tabular-nums")}
            value={shown}
            aria-invalid={problem ? true : undefined}
            aria-required={required}
            onChange={(e) => {
              setLeft(false);
              onChange(readDay(e.target.value, shown));
            }}
            onBlur={() => setLeft(true)}
          />
          <button
            ref={trigger}
            type="button"
            className="pv-cal-open"
            aria-label={`${label}: open the calendar`}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => (open ? close(true) : setOpen(true))}
          >
            <CalendarDays aria-hidden className="size-4" strokeWidth={1.8} />
          </button>
          {open ? (
            <Calendar
              label={label}
              anchor={box}
              value={isDay(value) ? value : ""}
              start={isDay(value) ? value : (opensOn ?? today())}
              yearFirst={yearFirst && !isDay(value)}
              optional={optional}
              min={min ?? DATE_LIMITS.min}
              max={max ?? DATE_LIMITS.max}
              onPick={(day) => {
                onChange(day);
                close(true);
              }}
              onClose={close}
            />
          ) : null}
        </div>
      )}
    </Field>
  );
}

interface CalendarProps extends Required<DayRange> {
  label: string;
  anchor: React.RefObject<HTMLElement | null>;
  value: string;
  start: string;
  yearFirst: boolean;
  optional: boolean;
  onPick: (day: string) => void;
  onClose: (refocus: boolean) => void;
}

function Calendar({ label, anchor, value, start, yearFirst, optional, min, max, onPick, onClose }: CalendarProps) {
  const clamp = (day: string) => (day < min ? min : day > max ? max : day);
  const [cursor, setCursor] = useState(clamp(start));
  const [view, setView] = useState<"days" | "months" | "years">(yearFirst ? "years" : "days");
  const panel = useRef<HTMLDivElement>(null);
  const isClient = useIsClient();
  const month = monthOf(cursor);
  const year = cursor.slice(0, 4);
  const weeks = weeksOf(month);
  const now = today();

  useAnchoredPosition(true, anchor, panel, { minWidth: 304 }, view === "days" ? weeks.length : 0);
  useOutsidePress(true, [panel, anchor], () => onClose(false));

  // start on the chosen day, month or year each time the view changes
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const at = panel.current?.querySelector<HTMLElement>("[data-cursor=true]");
      at?.focus({ preventScroll: true });
      const list = at?.closest<HTMLElement>(".years");
      if (at && list) list.scrollTop = at.offsetTop - list.clientHeight / 2 + at.offsetHeight / 2;
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);

  const toMonth = (next: string) => {
    const last = addDays(`${shiftMonth(next, 1)}-01`, -1);
    const day = `${next}-${cursor.slice(8)}`;
    setCursor(clamp(day > last ? last : day));
  };
  const move = (day: string) => {
    const next = clamp(day);
    setCursor(next);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus({ preventScroll: true }));
  };
  const onDayKey = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!by) return;
    event.preventDefault();
    move(addDays(cursor, by));
  };

  if (!isClient) return null;
  const years: string[] = [];
  for (let y = Number(max.slice(0, 4)); y >= Number(min.slice(0, 4)); y--) years.push(String(y));

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={`${label}: calendar`}
      className="pv-cal"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
      }}
    >
      <header>
        <button type="button" aria-expanded={view !== "days"} onClick={() => setView(view === "days" ? "years" : "days")} className="title">
          <span aria-live="polite">{view === "years" ? "Choose a year" : view === "months" ? year : monthName(month)}</span>
          <ChevronDown aria-hidden className={cn("size-4", view !== "days" && "rotate-180")} />
        </button>
        {view === "days" ? (
          <>
            <button type="button" aria-label="Previous month" disabled={month <= monthOf(min)} onClick={() => toMonth(shiftMonth(month, -1))}>
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" aria-label="Next month" disabled={month >= monthOf(max)} onClick={() => toMonth(shiftMonth(month, 1))}>
              <ChevronRight className="size-4" />
            </button>
          </>
        ) : null}
      </header>

      {view === "years" ? (
        <div className="years">
          {years.map((y) => (
            <button
              key={y}
              type="button"
              data-cursor={y === year}
              aria-pressed={y === value.slice(0, 4)}
              onClick={() => {
                toMonth(`${y}-${cursor.slice(5, 7)}`);
                setView("months");
              }}
            >
              {y}
            </button>
          ))}
        </div>
      ) : view === "months" ? (
        <div className="months">
          {MONTHS.map((m) => {
            const key = `${year}-${m}`;
            return (
              <button
                key={m}
                type="button"
                data-cursor={key === month}
                aria-pressed={key === value.slice(0, 7)}
                disabled={key < monthOf(min) || key > monthOf(max)}
                onClick={() => {
                  toMonth(key);
                  setView("days");
                }}
              >
                {monthName(key).slice(0, 3)}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="days" onKeyDown={onDayKey}>
          {WEEKDAYS.map((name) => (
            <span key={name} aria-hidden>
              {name.slice(0, 2)}
            </span>
          ))}
          {weeks.flat().map((day) =>
            monthOf(day) === month ? (
              <button
                key={day}
                type="button"
                data-day={day}
                data-cursor={day === cursor}
                tabIndex={day === cursor ? 0 : -1}
                aria-label={longDay(day)}
                aria-pressed={day === value}
                aria-current={day === now ? "date" : undefined}
                disabled={day < min || day > max}
                onClick={() => onPick(day)}
              >
                {Number(day.slice(8))}
              </button>
            ) : (
              <i key={day} />
            ),
          )}
        </div>
      )}

      {(now >= min && now <= max) || (optional && value) ? (
        <footer>
          {optional && value ? (
            <button type="button" onClick={() => onPick("")}>
              Clear
            </button>
          ) : null}
          {now >= min && now <= max ? (
            <button type="button" onClick={() => onPick(now)}>
              Today
            </button>
          ) : null}
        </footer>
      ) : null}
    </div>,
    document.body,
  );
}
