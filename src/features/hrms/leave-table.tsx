import { Fragment } from "react";
import type { CalendarLeave, DayPart, Leave, LeaveDetail, LeaveDocument, LeaveStatus, SpecialDay, Withdrawal } from "@/shared/api/leave";
import { loadTeamHistory } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDay, formatNumber, plural, today } from "@/shared/lib/format";
import { monthName, monthOf } from "@/shared/lib/month";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { FOCUS_RING } from "@/shared/ui/styles";
import { Tag } from "@/shared/ui/tag";
import { usePersonTone, type LeaveCalendarProps } from "./leave-calendar";
import { DecideButtons } from "./leave-decide";
import { DocumentLinks } from "./leave-documents";
import { stampOf } from "./leave-panel";
import { askedFor, asksToWithdraw, leaveDays, leaveName, PARTS, SPECIAL_DAYS, statusOf } from "./leave-row";
import { MonthHead } from "./month-head";

interface Row extends Pick<CalendarLeave, "id" | "employee_id" | "from_day" | "to_day" | "day_part" | "starts_midday" | "ends_midday" | "days"> {
  employee_name: string | null;
  status: LeaveStatus;
  /** Set for a birthday or anniversary, which nobody asked for. */
  special: SpecialDay | null;
  documents?: LeaveDocument[] | null;
  escalated_at?: string | null;
  withdrawal?: Withdrawal | null;
  leave_type_name?: string | null;
  unpaid_days?: string | null;
  /** Only in the history. */
  asked_from_day?: string | null;
  asked_to_day?: string | null;
  asked_days?: string | null;
  requested_at?: string;
  decided_at?: string | null;
  decided_by_name?: string | null;
}

interface RowsProps {
  rows?: Row[];
  error?: string;
  empty: string;
  /** Requests this person may approve or reject. */
  toApprove: Leave[];
  onChanged: () => Promise<void>;
  /** With people chosen, their rows stand out. */
  chosen?: string[];
  /** Adds the year, when it was asked for and who decided. */
  past?: boolean;
  /** All rows are about one person, who is named above the table. */
  unnamed?: boolean;
  /** Opens one person, from their name or anywhere else on the row. */
  onOpen?: (employeeId: string) => void;
  /** Said above the rows that follow the waiting ones, when there are any. */
  rest?: string;
}

/** How much of the first and of the last day is leave. Nothing when this person may not know. */
function partsOf({ day_part, starts_midday, ends_midday }: Row): [DayPart, DayPart] | null {
  if (!day_part) return null;
  if (day_part !== "full") return [day_part, day_part];
  return [starts_midday ? "second_half" : "full", ends_midday ? "first_half" : "full"];
}

/** A small circle, full or half filled, with the words. */
function Part({ part }: { part: DayPart }) {
  return (
    <span className="lt-part" data-part={part}>
      <i aria-hidden="true" />
      {PARTS[part]}
    </span>
  );
}

/** One line for each leave, birthday and anniversary. What waits for this person has Approve and Reject on its line. */
function Rows({ rows, error, empty, toApprove, onChanged, chosen = [], past = false, unnamed = false, onOpen, rest }: RowsProps) {
  const toneOf = usePersonTone();
  const dayName = (day: string) => formatDay(day) + (past ? ` ${day.slice(0, 4)}` : "");
  const waiting = new Map(toApprove.map((l) => [l.id, l]));
  const columns = [...(unnamed ? [] : ["Name"]), "Type", "From Date", "To Date", "Leave Days", "Documents", "Status"];
  const asked = rest ? (rows?.filter((r) => waiting.has(r.id)).length ?? 0) : 0;
  const heading = (text: string) => (
    <tr className="cap">
      <th scope="rowgroup" colSpan={columns.length}>
        {text}
      </th>
    </tr>
  );
  return (
    <div className="lt" aria-busy={!rows && !error}>
      <table>
        <thead>
          <tr>
            {columns.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {asked ? heading(`Pending approvals (${asked})`) : null}
          {rows?.map((r, i) => {
            const mine = waiting.get(r.id);
            const withdrawing = asksToWithdraw(r);
            const wanted = askedFor({ asked_from_day: null, asked_to_day: null, asked_days: null, ...r });
            const unpaid = Number(r.unpaid_days ?? 0);
            // what they still have, for whoever decides
            const left = mine && "applicant_available_balance" in mine ? (mine as LeaveDetail).applicant_available_balance : undefined;
            const parts = partsOf(r);
            const reason = withdrawing ? (r.withdrawal?.reason ?? "") : mine && "reason" in mine ? String(mine.reason ?? "") : "";
            return (
              <Fragment key={r.id}>
                {rest && asked && i === asked ? heading(rest) : null}
                <tr
                  data-person={toneOf(r.employee_id)}
                  className={cn(chosen.length && (chosen.includes(r.employee_id) ? "chosen" : "faded"), onOpen && "opens")}
                  onClick={
                    onOpen &&
                    ((event) => {
                      // the documents and the answers on a row have their own buttons
                      if (!(event.target as Element).closest("a, button")) onOpen(r.employee_id);
                    })
                  }
                >
                  {unnamed ? null : (
                    <th scope="row">
                      {onOpen ? (
                        <button type="button" className={FOCUS_RING} title={`Leave history of ${r.employee_name}`} onClick={() => onOpen(r.employee_id)}>
                          {r.employee_name}
                        </button>
                      ) : (
                        r.employee_name
                      )}
                    </th>
                  )}
                  <td>
                    {r.special ? SPECIAL_DAYS[r.special] : withdrawing ? `Cancel ${r.leave_type_name ?? "leave"}` : leaveName(r)}
                    {reason ? <small title={reason}>{reason}</small> : null}
                  </td>
                  <td>
                    {dayName(r.from_day)}
                    {parts ? <Part part={parts[0]} /> : null}
                    {past && r.requested_at && !r.special ? <small>Asked on {formatDay(dayOf(r.requested_at))}</small> : null}
                  </td>
                  <td>
                    {dayName(r.to_day)}
                    {parts ? <Part part={parts[1]} /> : null}
                  </td>
                  <td>
                    {r.special ? "None" : leaveDays({ days: r.days ?? "0" })}
                    {unpaid ? <small className="unpaid">{unpaid === Number(r.days) ? "Unpaid" : `${formatNumber(unpaid)} unpaid`}</small> : null}
                    {left === undefined ? null : <small>{plural(Number(left), "day")} left</small>}
                    {wanted ? <small title={`Asked for ${wanted}`}>Of {leaveDays({ days: r.asked_days ?? "0" })}</small> : null}
                  </td>
                  <td>{r.documents?.length ? <DocumentLinks documents={r.documents} /> : "–"}</td>
                  <td>
                    <Tag>{statusOf(r)}</Tag>
                    {mine ? (
                      <span className="act">
                        <DecideButtons leave={mine} onChanged={onChanged} className="h-7! px-2.5! text-[12.5px]!" />
                      </span>
                    ) : null}
                    {past && r.decided_by_name && r.decided_at && !r.special ? (
                      <small>
                        {r.status === "cancelled" ? "Approved " : ""}by {r.decided_by_name}, {formatDay(dayOf(r.decided_at))}
                      </small>
                    ) : null}
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {rows?.length ? null : <p>{error ?? (rows ? empty : "Loading…")}</p>}
    </div>
  );
}

interface TableProps {
  toApprove: Leave[];
  onChanged: () => Promise<void>;
}

/** The same month as the team calendar, one line for each. What waits for this person comes first, whatever month it is in. */
export function LeaveTable({ month, onMonth, feed, error, chosen, ...rest }: LeaveCalendarProps & TableProps) {
  const { me } = useApp();
  const mine = new Set(rest.toApprove.map((l) => l.id));
  const inMonth: Row[] | undefined = feed && [
    ...feed.leaves.filter((l) => !mine.has(l.id)).map((l) => ({ ...l, special: null })),
    ...feed.birthdays.filter((b) => b.on_leave).map((b) => ({
      ...b,
      id: `${b.employee_id} ${b.leave_type} ${b.day}`,
      from_day: b.day,
      to_day: b.day,
      day_part: "full" as const,
      starts_midday: false,
      ends_midday: false,
      days: null,
      status: "approved" as const,
      special: b.leave_type,
    })),
  ]
    // the feed also has days of the months around this one
    .filter((r) => r.employee_id !== me.id && monthOf(r.from_day) <= month && monthOf(r.to_day) >= month)
    .sort((a, b) => a.from_day.localeCompare(b.from_day) || a.employee_name.localeCompare(b.employee_name));
  const rows = inMonth && [
    ...[...rest.toApprove].sort((a, b) => a.from_day.localeCompare(b.from_day)).map((l) => ({ ...l, special: null })),
    ...inMonth,
  ];

  return (
    <section className="lc lc-rows" aria-label="Team leave table">
      <MonthHead month={month} onMonth={onMonth} weekdays={false} />
      <Rows rows={rows} error={error} empty="No one is on leave this month." rest={monthName(month)} chosen={chosen} {...rest} />
    </section>
  );
}

interface HistoryProps extends TableProps {
  names: string[];
  chosen: string[];
  onChoose: (ids: string[]) => void;
  /** The people of the team that is shown. Without it everyone is. */
  only?: Set<string>;
}

/** All leave the chosen people ever asked for, whatever became of it. With no one chosen it is the whole team's, and a row opens its person. */
export function HistoryTable({ names, chosen, onChoose, only, toApprove, onChanged }: HistoryProps) {
  const { value, error } = useLoaded(`history ${stampOf(toApprove)}`, loadTeamHistory);
  // some people decide for others than their own team
  const others = toApprove.filter((l) => !value?.some((v) => v.id === l.id));
  const rows = value
    ?.concat(others)
    .filter((l) => (!chosen.length || chosen.includes(l.employee_id)) && (!only || only.has(l.employee_id)))
    .map((l) => ({ ...l, special: l.leave_type === "leave" ? null : l.leave_type }))
    // these days are credited ahead, and those are not history yet
    .filter((l) => !l.special || l.from_day <= today())
    .sort((a, b) => b.from_day.localeCompare(a.from_day));
  // someone outside the team is only known from their request
  const shown = names.length || !chosen.length ? names : [...new Set(rows?.map((r) => r.employee_name))];
  return (
    <section className="lc lc-rows" aria-label="Leave history">
      <div className="lc-head">
        <h2 aria-live="polite">{shown.length ? `Leave History of ${shown.join(", ")}` : "Leave History of the Team"}</h2>
        {chosen.length ? (
          <button type="button" className="pv-link text-[13.5px]" onClick={() => onChoose([])}>
            ← Whole Team
          </button>
        ) : null}
      </div>
      <Rows
        key={chosen.join()} // starts at the top again
        past
        unnamed={chosen.length === 1}
        onOpen={chosen.length === 1 ? undefined : (id) => onChoose([id])}
        rows={rows}
        error={error}
        empty="No leave yet."
        toApprove={toApprove}
        onChanged={onChanged}
      />
    </section>
  );
}
