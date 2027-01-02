"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { DayPart, Leave, Middays } from "@/shared/api/leave";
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

/** How much of the picked days is leave: part for a single day, the others for more days. */
export interface Halves extends Middays {
  part: DayPart;
}
const WHOLE: Halves = { part: "full", starts_midday: false, ends_midday: false };

/** Leave that is waiting or approved on any of these days. The two halves of one day do not clash. */
export const clashesOn = (leaves: Leave[], from: string, to: string, { part, starts_midday, ends_midday } = WHOLE) =>
  leaves.filter(
    (l) =>
      (l.status === "pending" || l.status === "approved") &&
      l.from_day <= to &&
      l.to_day >= from &&
      // on a day that both touch, one ends at midday and the other starts then
      !(l.to_day === from && (l.ends_midday || l.day_part === "first_half") && (starts_midday || part === "second_half")) &&
      !(l.from_day === to && (l.starts_midday || l.day_part === "second_half") && (ends_midday || part === "first_half")),
  );

/** Which half of this day is leave, when it is not the whole day. */
const halfOf = (day: string, from: string | null, to: string | null, { part, starts_midday, ends_midday }: Halves) => {
  if (from === to) return day === from && part !== "full" ? part : undefined;
  if (day === from && starts_midday) return "second_half";
  return day === to && ends_midday ? "first_half" : undefined;
};

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

interface LeaveRangeProps {
  value: Range | null;
  onChange: (range: Range) => void;
  /** First day that can be picked. */
  min: string;
  /** Own leave, to warn about days that are already taken. */
  leaves: Leave[];
  halves: Halves;
}

/** Calendar for picking the first and the last day. It warns about own leave while the days are being picked. */
export function LeaveRange({ value, onChange, min, leaves, halves }: LeaveRangeProps) {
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
  const clashes = from && to ? clashesOn(leaves, from, to, halves) : [];
  // the same days fit when only half of the first or the last one is taken
  const fitsInHalves =
    clashes.length > 0 &&
    !!from &&
    !!to &&
    (from === to
      ? (["first_half", "second_half"] as const).some((part) => !clashesOn(leaves, from, to, { ...WHOLE, part }).length)
      : !clashesOn(leaves, from, to, { part: "full", starts_midday: true, ends_midday: true }).length);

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
          {value?.to ? shortDay(value.to) : from ? "Same day" : "–"}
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
                // their own birthday or anniversary leave looks like that, not like other leave
                const ownDay = own && own.leave_type !== "leave";
                const kind = ownDay
                  ? "birthday taken"
                  : own
                    ? own.status === "pending"
                      ? "leave wait"
                      : "leave"
                    : holiday
                      ? "holiday"
                      : birthday
                        ? "birthday"
                        : "";
                const about = [
                  own ? (own.status === "pending" ? "leave pending" : ownDay ? "birthday or anniversary leave" : "on leave") : "",
                  holiday ?? "",
                  birthday && !ownDay ? `your ${SPECIAL_DAYS[birthday.leave_type].toLowerCase()}` : "",
                ].filter(Boolean);
                return (
                  <div
                    key={day}
                    className={cn(inRange && "in", day === from && "first", day === to && "last", inRange && clashes.some((l) => l.from_day <= day && l.to_day >= day) && "clash")}
                    data-half={halfOf(day, from, to, halves)}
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
                        (isWeekend(day, feed?.saturdays_off ?? []) || holiday) && "end",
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
              {clashes.map((l) => `${leaveDates(l)} (${l.status === "pending" ? "pending" : "approved"})`).join(" and ")}. Pick other
              days{fitsInHalves ? (from === to ? " or the other half" : " or only half of the first or last day") : ""}.
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
