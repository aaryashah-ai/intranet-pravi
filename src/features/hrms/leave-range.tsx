"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { DayPart, Leave } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { addDays, today } from "@/shared/lib/format";
import { isWeekend, longDay, monthOf, shortDay, weeksOf } from "@/shared/lib/month";
import { useApp } from "@/shared/store/app-store";
import { CalendarKey, useMonthFeed } from "./leave-calendar";
import { leaveDates, SPECIAL_DAYS } from "./leave-row";
import { MonthHead } from "./month-head";

/** Without a last day the leave is for one day. */
export interface Range {
  from: string;
  to: string | null;
}

/** Leave that is waiting or approved on any of these days. The two halves of one day do not clash. */
export const clashesOn = (leaves: Leave[], from: string, to: string, part: DayPart = "full") =>
  leaves.filter(
    (l) =>
      (l.status === "pending" || l.status === "approved") &&
      l.from_day <= to &&
      l.to_day >= from &&
      (part === "full" || l.day_part === "full" || l.day_part === part),
  );

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

interface LeaveRangeProps {
  value: Range | null;
  onChange: (range: Range) => void;
  /** First day that can be picked. */
  min: string;
  /** Own leave, to warn about days that are already taken. */
  leaves: Leave[];
  /** Half of a single day, or whole days. */
  part: DayPart;
}

/** Calendar for picking the first and the last day. It warns about own leave while the days are being picked. */
export function LeaveRange({ value, onChange, min, leaves, part }: LeaveRangeProps) {
  const { me } = useApp();
  const [month, setMonth] = useState(() => monthOf(today()));
  const [over, setOver] = useState<string | null>(null);
  const [cursor, setCursor] = useState(today);
  const grid = useRef<HTMLDivElement>(null);
  const toFocus = useRef<string | null>(null);
  const { value: feed } = useMonthFeed(month);
  const weeks = weeksOf(month);

  const from = value?.from ?? null;
  // until the last day is picked, the range follows the pointer
  const to = value && (value.to ?? (over && over > value.from ? over : value.from));
  const clashes = from && to ? clashesOn(leaves, from, to, from === to ? part : "full") : [];

  const pick = (day: string) => {
    setCursor(day);
    onChange(value && !value.to && day >= value.from ? { from: value.from, to: day } : { from: day, to: null });
  };

  useEffect(() => {
    if (!toFocus.current) return;
    grid.current?.querySelector<HTMLElement>(`[data-day="${toFocus.current}"]`)?.focus();
    toFocus.current = null;
  });
  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = addDays((event.target as HTMLElement).dataset.day ?? cursor, step);
    if (next < min) return;
    toFocus.current = next;
    setCursor(next);
    setOver(next);
    setMonth(monthOf(next));
  };
  // Tab stops at one day, and the arrow keys move from there
  const stop = monthOf(cursor) === month && cursor >= min ? cursor : weeks.flat().find((d) => monthOf(d) === month && d >= min);

  return (
    <div>
      <div className="lc-picked" aria-live="polite">
        <p className={cn(!from && "next")}>
          <small>First day</small>
          {from ? shortDay(from) : "Pick a day"}
        </p>
        <p className={cn(from && !value?.to && "next")}>
          <small>Last day</small>
          {value?.to ? shortDay(value.to) : from ? "Same day, or pick one" : "–"}
        </p>
      </div>
      <div className="lc lc-pick">
        <MonthHead month={month} onMonth={setMonth} />
        <div ref={grid} onKeyDown={onKeyDown} onPointerLeave={() => setOver(null)}>
          {weeks.map((week) => (
            <div key={week[0]} className="row">
              {week.map((day) => {
                const inRange = !!from && !!to && day >= from && day <= to;
                const own = clashesOn(leaves, day, day)[0];
                const holiday = feed?.holidays.find((h) => h.day === day)?.name;
                const birthday = feed?.birthdays?.find((b) => b.day === day && b.employee_id === me.id);
                const kind = own ? (own.status === "pending" ? "leave wait" : "leave") : holiday ? "holiday" : birthday ? "birthday" : "";
                const about = [
                  own ? (own.status === "pending" ? "leave waiting for approval" : "on leave") : "",
                  holiday ?? "",
                  birthday ? `your ${SPECIAL_DAYS[birthday.leave_type].toLowerCase()} leave` : "",
                ].filter(Boolean);
                return (
                  <div
                    key={day}
                    className={cn(inRange && "in", day === from && "first", day === to && "last", inRange && own && "clash")}
                  >
                    <button
                      type="button"
                      data-day={day}
                      disabled={day < min}
                      tabIndex={day === stop ? 0 : -1}
                      aria-pressed={inRange}
                      aria-label={[longDay(day), ...about].join(", ")}
                      title={about.join(", ") || undefined}
                      onClick={() => pick(day)}
                      onPointerEnter={(event) => {
                        if (event.pointerType === "mouse") setOver(day);
                      }}
                      className={cn(
                        monthOf(day) !== month && "out",
                        (isWeekend(day) || holiday || birthday) && "end",
                        day === today() && "today",
                      )}
                    >
                      {Number(day.slice(8))}
                      {kind ? <i className={kind} /> : null}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <CalendarKey leave="Your leave" birthday="Your birthday or anniversary" />
      </div>
      <div role="alert">
        {clashes.length ? (
          <p className="lc-warn">
            <TriangleAlert className="size-4" aria-hidden="true" />
            <span>
              You already have leave on{" "}
              {clashes.map((l) => `${leaveDates(l)} (${l.status === "pending" ? "waiting" : "approved"})`).join(" and ")}. Pick other
              days{clashes.every((l) => l.day_part !== "full") && from === to ? " or the other half" : ""}.
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
