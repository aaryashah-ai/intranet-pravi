"use client";

import { Cake, Sparkles } from "lucide-react";
import { loadCalendar, type CalendarFeed, type DayPart } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { today } from "@/shared/lib/format";
import { isWeekend, monthOf, weeksOf } from "@/shared/lib/month";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { asksToWithdraw, leaveDates, PARTS, SPECIAL_DAYS } from "./leave-row";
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
  /** Set when it is not a whole day. */
  part?: DayPart | null;
  /** Number of the person's colour. Own leave has none. */
  tone?: number;
  /** Stands out, or steps back, while people are chosen. */
  look?: "chosen" | "faded";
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
    ...(feed?.birthdays.filter(shown) ?? []).map((b) => ({
      id: `${b.employee_id} ${b.leave_type} ${b.day}`,
      from: b.day,
      to: b.day,
      kind: "birthday" as const,
      text: `${b.employee_id === me.id ? "Your" : `${b.employee_name.split(" ")[0]}'s`} ${b.leave_type}`,
      about: `${b.employee_id === me.id ? "Your" : `${b.employee_name}'s`} ${SPECIAL_DAYS[b.leave_type].toLowerCase()} leave`,
      look: lookOf(b.employee_id),
    })),
    ...leaves.map((l) => ({
      id: l.id,
      from: l.from_day,
      to: l.to_day,
      kind: "leave" as const,
      text: team ? l.employee_name : l.status === "pending" ? "Waiting" : "On leave",
      state:
        [l.day_part && l.day_part !== "full" ? PARTS[l.day_part] : "", team ? (l.status === "pending" ? "Applied" : "Approved") : "", asksToWithdraw(l) ? "withdrawal waiting" : ""]
          .filter(Boolean)
          .join(" · ") || undefined,
      part: l.day_part,
      about: `${team ? `${l.employee_name}: ` : ""}${l.status === "pending" ? "applied for leave, waiting for approval" : asksToWithdraw(l) ? "approved leave, and asks to withdraw it" : "approved leave"}`,
      waiting: l.status === "pending",
      tone: team ? toneOf(l.employee_id) : undefined,
      look: lookOf(l.employee_id),
    })),
  ].sort((a, b) => a.from.localeCompare(b.from) || b.to.localeCompare(a.to));

  return (
    <section className="lc lc-month" aria-label={team ? "Team calendar" : "My calendar"}>
      <MonthHead month={month} onMonth={onMonth} />
      <div aria-busy={!feed && !error}>
        {weeksOf(month).map((week) => (
          <Week key={week[0]} week={week} month={month} marks={marks} />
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
    ["leave wait", "Waiting for approval"],
    ["holiday", "Holiday"],
    ["birthday", birthday],
    ...(sundays ? [["sunday", "Sunday"]] : []),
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

function Week({ week, month, marks }: { week: string[]; month: string; marks: Mark[] }) {
  const now = today();
  const inWeek = marks.filter((m) => m.from <= week[6] && m.to >= week[0]);
  // each bar takes the first line that is free on its days
  const ends: string[] = [];
  const placed = inWeek.map((mark) => {
    const free = ends.findIndex((end) => end < mark.from);
    const line = free < 0 ? ends.length : free;
    ends[line] = mark.to;
    return { mark, line };
  });
  const holidays = new Set(inWeek.filter((m) => m.kind === "holiday").map((m) => m.from));

  return (
    <div className="lc-week">
      <div className="lc-days">
        {week.map((day, i) => (
          <div
            key={day}
            className={cn(
              monthOf(day) !== month && "out",
              isWeekend(day) && "end",
              i === 6 && "sun",
              holidays.has(day) && "off",
              day === now && "today",
            )}
          >
            <time dateTime={day}>{Number(day.slice(8))}</time>
          </div>
        ))}
      </div>
      {placed.map(({ mark, line }) => {
        const start = mark.from < week[0] ? 0 : week.indexOf(mark.from);
        const end = mark.to > week[6] ? 6 : week.indexOf(mark.to);
        const dates = leaveDates({ from_day: mark.from, to_day: mark.to, day_part: mark.part });
        return (
          <div
            key={mark.id}
            tabIndex={0}
            data-person={mark.tone}
            // the text over a bar near the right edge opens to the left, so it stays on the screen
            data-end={start > 3 || undefined}
            className={cn("lc-bar", mark.kind, mark.look, mark.waiting && "wait", mark.from < week[0] && "before", mark.to > week[6] && "after")}
            style={{ gridColumn: `${start + 1} / ${end + 2}`, gridRow: line + 1 }}
          >
            {mark.kind === "birthday" ? <Cake aria-hidden="true" /> : mark.kind === "holiday" ? <Sparkles aria-hidden="true" /> : null}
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
