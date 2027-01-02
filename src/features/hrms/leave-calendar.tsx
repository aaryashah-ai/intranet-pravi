"use client";

import { Cake, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { loadCalendar, type CalendarFeed } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { today } from "@/shared/lib/format";
import { isWeekend, monthOf, weeksOf } from "@/shared/lib/month";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { asksToWithdraw, leaveDates, leaveDays, PARTS, SPECIAL_DAYS, type Dates } from "./leave-row";
import { MonthHead } from "./month-head";

/** Colours for people in the team calendar, see leave.css. */
const TONES = 8;

interface Mark {
  id: string;
  from: string;
  to: string;
  kind: "holiday" | "birthday" | "leave";
  text: string;
  /** Second line of a team bar: where the leave stands. */
  state?: string;
  /** Said on hover and to screen readers. The dates are added to it. */
  about?: string;
  waiting?: boolean;
  /** A birthday or anniversary on which the person is on leave. */
  taken?: boolean;
  /** Which halves of its days are leave. */
  halves?: Omit<Dates, "from_day" | "to_day">;
  /** Number of the person's colour. Own leave has none. */
  tone?: number;
  /** Stands out, or steps back, while people are chosen. */
  look?: "chosen" | "faded";
}

/** Short enough for a day of the calendar. */
const DAY_NAMES = { birthday: "Birthday", anniversary: "Anniversary" };

/** From this window size on, "My leave" and "My team" fill the window and do not scroll. The same as .leave-fill in leave.css. */
const FILLS_WINDOW = "(min-width: 1024px) and (min-height: 540px)";
/** Height of the day number, and of a bar with and without its second line, with the space below it. The same as in leave.css. */
const HEIGHTS = { day: 34, tightDay: 24, bar: 40, line: 28, tightLine: 22 };

/** How many bars fit under each other in a week. They are drawn small only when the fullest week needs it. */
function useRoom(weeks: number, needed: number, twoLines: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(Infinity);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const fills = window.matchMedia(FILLS_WINDOW);
    const measure = () => setHeight(fills.matches ? element.clientHeight : Infinity);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    fills.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      fills.removeEventListener("change", measure);
    };
  }, []);
  const week = height / weeks;
  const count = (day: number, bar: number) => Math.floor((week - day) / bar);
  const roomy = count(HEIGHTS.day, twoLines ? HEIGHTS.bar : HEIGHTS.line);
  return roomy > 0 && roomy >= needed ? { box, bars: roomy, tight: false } : { box, bars: Math.max(1, count(HEIGHTS.tightDay, HEIGHTS.tightLine)), tight: true };
}

/** Number of a person's colour, the same everywhere on the leave pages. */
export function usePersonTone() {
  const { data } = useApp();
  return (id: string) => Math.max(0, data.people.findIndex((p) => p.id === id)) % TONES;
}

/** Everything in the weeks a month touches. It is read again when stamp changes. */
export function useMonthFeed(month: string, stamp = "") {
  const weeks = weeksOf(month);
  return useLoaded(`${month} ${stamp}`, () => loadCalendar(weeks[0][0], weeks[weeks.length - 1][6]));
}

export interface LeaveCalendarProps {
  month: string;
  onMonth: (month: string) => void;
  feed?: CalendarFeed;
  error?: string;
  /** Shows the leave of the people in the team in place of one's own. */
  team?: boolean;
  /** The employees whose leave stands out in the team calendar. With no one chosen all look alike. */
  chosen?: string[];
}

/** A month with leave as bars, company holidays, and birthday and anniversary leave. */
export function LeaveCalendar({ month, onMonth, feed, error, team = false, chosen = [] }: LeaveCalendarProps) {
  const { me } = useApp();
  const toneOf = usePersonTone();
  const shown = (l: { employee_id: string }) => (l.employee_id !== me.id) === team;
  const lookOf = (id: string): Mark["look"] => (chosen.length ? (chosen.includes(id) ? "chosen" : "faded") : undefined);
  const leaves = feed?.leaves.filter(shown) ?? [];
  const marks: Mark[] = [
    ...(feed?.holidays ?? []).map((h) => ({ id: h.id, from: h.day, to: h.day, kind: "holiday" as const, text: h.name })),
    ...(feed?.birthdays.filter(shown) ?? []).map((b) => {
      const own = b.employee_id === me.id;
      const whose = own ? "Your" : `${b.employee_name}'s`;
      return {
        id: `${b.employee_id} ${b.leave_type} ${b.day}`,
        from: b.day,
        to: b.day,
        kind: "birthday" as const,
        // only the person and those who manage their leave are told that they are off for it
        taken: b.on_leave,
        text: own ? DAY_NAMES[b.leave_type] + (b.on_leave ? " leave" : "") : b.employee_name.split(" ")[0],
        state: own ? undefined : DAY_NAMES[b.leave_type] + (b.on_leave ? " leave" : ""),
        about: b.on_leave
          ? `${own ? "You are" : `${b.employee_name} is`} on ${SPECIAL_DAYS[b.leave_type].toLowerCase()} leave`
          : `${whose} ${SPECIAL_DAYS[b.leave_type].toLowerCase()}`,
        look: lookOf(b.employee_id),
      };
    }),
    ...leaves.map((l) => ({
      id: l.id,
      from: l.from_day,
      to: l.to_day,
      kind: "leave" as const,
      text: team ? l.employee_name : l.working ? "Working from home" : (l.leave_type_name ?? (l.status === "pending" ? "Pending" : "On leave")),
      state:
        [l.working && team ? "Home" : "", l.day_part && l.day_part !== "full" ? PARTS[l.day_part] : "", team ? (l.status === "pending" ? "Pending" : "Approved") : "", asksToWithdraw(l) ? "cancellation pending" : ""]
          .filter(Boolean)
          .join(" · ") || undefined,
      halves: l,
      about: `${team ? `${l.employee_name}: ` : ""}${l.status === "pending" ? "leave pending approval" : asksToWithdraw(l) ? "approved leave, and asks to cancel it" : l.working ? "approved" : "approved leave"}${[
        l.leave_type_name,
        Number(l.unpaid_days ?? 0) ? leaveDays({ days: l.days ?? "0", unpaid_days: l.unpaid_days }) : "",
      ]
        .filter(Boolean)
        .map((part) => `, ${part}`)
        .join("")}`,
      waiting: l.status === "pending",
      tone: team ? toneOf(l.employee_id) : undefined,
      look: lookOf(l.employee_id),
    })),
  ].sort((a, b) => a.from.localeCompare(b.from) || b.to.localeCompare(a.to));
  const weeks = weeksOf(month);
  const placed = weeks.map((week) => place(week, marks));
  const needed = Math.max(...placed.map((bars) => Math.max(0, ...bars.map(({ line }) => line + 1))));
  const { box, bars, tight } = useRoom(weeks.length, needed, team);

  return (
    <section className="lc lc-month" aria-label={team ? "Team calendar" : "My calendar"}>
      <MonthHead month={month} onMonth={onMonth} />
      <div ref={box} className={cn("lc-weeks", tight && "tight")} aria-busy={!feed && !error}>
        {weeks.map((week, i) => (
          <Week key={week[0]} week={week} month={month} all={placed[i]} bars={bars} low={i >= weeks.length / 2} saturdaysOff={feed?.saturdays_off ?? []} />
        ))}
      </div>
      {error ? (
        <p role="alert" className="px-4 pt-3 text-[13px] text-(--st-danger)">
          {error}
        </p>
      ) : null}
      <CalendarKey leave={team ? "Leave, one colour per person" : "Your leave"} birthday="Birthday or anniversary" sundays />
    </section>
  );
}

/** What the colours mean. */
export function CalendarKey({ leave, birthday, sundays = false }: { leave: string; birthday: string; sundays?: boolean }) {
  const rows = [
    ["leave", leave],
    ["leave wait", "Pending"],
    ["holiday", "Holiday"],
    ["birthday", birthday],
    ...(sundays ? [["birthday taken", "Birthday or anniversary leave"], ["sunday", "Sunday"]] : []),
  ];
  return (
    <div className="lc-key">
      {rows.map(([kind, text]) => (
        <span key={kind}>
          <i className={kind} />
          {text}
        </span>
      ))}
    </div>
  );
}

interface Placed {
  mark: Mark;
  /** Counted from the top. */
  line: number;
}

/** Puts what is in a week on lines. Each takes the first line that is free on its days. */
function place(week: string[], marks: Mark[]): Placed[] {
  // what must be seen comes first: the chosen people, then holidays
  const rank = (m: Mark) => (m.look === "chosen" ? 0 : m.kind === "holiday" ? 1 : 2);
  const lines: Mark[][] = [];
  return marks
    .filter((m) => m.from <= week[6] && m.to >= week[0])
    .sort((a, b) => rank(a) - rank(b))
    .map((mark) => {
      const free = lines.findIndex((line) => line.every((other) => other.to < mark.from || other.from > mark.to));
      const line = free < 0 ? lines.length : free;
      (lines[line] ??= []).push(mark);
      return { mark, line };
    });
}

interface WeekProps {
  week: string[];
  month: string;
  all: Placed[];
  /** How many bars fit under each other. */
  bars: number;
  /** In the lower half of the month, where the list of hidden leave opens upwards. */
  low: boolean;
  saturdaysOff: number[];
}

function Week({ week, month, all, bars, low, saturdaysOff }: WeekProps) {
  const now = today();
  const on = (mark: Mark, day: string) => mark.from <= day && mark.to >= day;
  const placed = all.filter(({ line }) => line < bars);
  const hidden = all.filter(({ line }) => line >= bars).map(({ mark }) => mark);
  const holidays = new Set(all.filter(({ mark }) => mark.kind === "holiday").map(({ mark }) => mark.from));

  return (
    <div className="lc-week">
      <div className="lc-days">
        {week.map((day, i) => (
          <div
            key={day}
            className={cn(
              monthOf(day) !== month && "out",
              isWeekend(day, saturdaysOff) && "end",
              i === 6 && "sun",
              holidays.has(day) && "off",
              day === now && "today",
            )}
          >
            <time dateTime={day}>{Number(day.slice(8))}</time>
            <More marks={hidden.filter((mark) => on(mark, day))} low={low} end={i > 3} />
          </div>
        ))}
      </div>
      {placed.map(({ mark, line }) => {
        const start = mark.from < week[0] ? 0 : week.indexOf(mark.from);
        const end = mark.to > week[6] ? 6 : week.indexOf(mark.to);
        const dates = leaveDates({ ...mark.halves, from_day: mark.from, to_day: mark.to });
        return (
          <div
            key={mark.id}
            tabIndex={0}
            data-person={mark.tone}
            // the text over a bar near the right edge opens to the left, so it stays on the screen
            data-end={start > 3 || undefined}
            className={cn("lc-bar", mark.kind, mark.look, mark.waiting && "wait", mark.taken && "taken", mark.from < week[0] && "before", mark.to > week[6] && "after")}
            data-starts-midday={(mark.halves?.starts_midday && mark.from >= week[0]) || undefined}
            data-ends-midday={(mark.halves?.ends_midday && mark.to <= week[6]) || undefined}
            style={{ gridColumn: `${start + 1} / ${end + 2}`, gridRow: line + 1, "--days": end - start + 1 } as CSSProperties}
          >
            {mark.kind === "birthday" && !mark.taken ? <Cake aria-hidden="true" /> : mark.kind === "holiday" ? <Sparkles aria-hidden="true" /> : null}
            <span className="name">
              {mark.text}
              {mark.state ? <small>{mark.state}</small> : null}
            </span>
            <span className="tip" role="tooltip">
              <b>{mark.about ?? mark.text}</b>
              {dates}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Counts what does not fit on a day. The list opens on hover, or when it is chosen with the keyboard. */
function More({ marks, low, end }: { marks: Mark[]; low: boolean; end: boolean }) {
  if (!marks.length) return null;
  return (
    <button type="button" className="lc-more" data-low={low || undefined} data-end={end || undefined}>
      +{marks.length}
      <span className="sr-only"> more</span>
      <span className="tip">
        {marks.map((mark) => (
          <span key={mark.id}>
            <b>{mark.about ?? mark.text}</b>
            {leaveDates({ ...mark.halves, from_day: mark.from, to_day: mark.to })}
          </span>
        ))}
      </span>
    </button>
  );
}
