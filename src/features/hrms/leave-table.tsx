import type { CalendarLeave, Leave, LeaveDocument, LeaveStatus } from "@/shared/api/leave";
import { loadTeamHistory } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDay, today } from "@/shared/lib/format";
import { monthOf } from "@/shared/lib/month";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { Tag } from "@/shared/ui/tag";
import { usePersonTone, type LeaveCalendarProps } from "./leave-calendar";
import { DecideButtons } from "./leave-decide";
import { DocumentLinks } from "./leave-documents";
import { stampOf } from "./leave-panel";
import { leaveDays, PARTS, STATUS } from "./leave-row";
import { MonthHead } from "./month-head";

interface Row extends Pick<CalendarLeave, "id" | "employee_id" | "from_day" | "to_day" | "day_part" | "days"> {
  employee_name: string | null;
  status: LeaveStatus;
  birthday: boolean;
  documents?: LeaveDocument[] | null;
  /** Only in the history. */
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
}

/** One line for each leave and birthday. What waits for this person has Approve and Reject on its line. */
function Rows({ rows, error, empty, toApprove, onChanged, chosen = [], past = false, unnamed = false }: RowsProps) {
  const toneOf = usePersonTone();
  const dayName = (day: string) => formatDay(day) + (past ? ` ${day.slice(0, 4)}` : "");
  const waiting = new Map(toApprove.map((l) => [l.id, l]));
  const columns = [...(unnamed ? [] : ["Name"]), "Type", "From date", "To date", "Leave days", "Documents", "Status"];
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
          {rows?.map((r) => {
            const mine = waiting.get(r.id);
            const reason = mine && "reason" in mine ? String(mine.reason ?? "") : "";
            return (
              <tr
                key={r.id}
                data-person={toneOf(r.employee_id)}
                className={cn(chosen.length && (chosen.includes(r.employee_id) ? "chosen" : "faded"))}
              >
                {unnamed ? null : <th scope="row">{r.employee_name}</th>}
                <td>
                  {r.birthday ? "Birthday" : "Leave"}
                  {reason ? <small title={reason}>{reason}</small> : null}
                </td>
                <td>
                  {dayName(r.from_day)}
                  {past && r.requested_at && !r.birthday ? <small>Asked on {formatDay(dayOf(r.requested_at))}</small> : null}
                </td>
                <td>{dayName(r.to_day)}</td>
                <td>
                  {r.birthday ? "None" : leaveDays({ days: r.days ?? "0" })}
                  {r.day_part && r.day_part !== "full" ? <small>{PARTS[r.day_part]}</small> : null}
                </td>
                <td>{r.documents?.length ? <DocumentLinks documents={r.documents} /> : "–"}</td>
                <td>
                  <Tag>{STATUS[r.status]}</Tag>
                  {mine ? (
                    <span className="act">
                      <DecideButtons leave={mine} onChanged={onChanged} className="h-7! px-2.5! text-[12.5px]!" />
                    </span>
                  ) : null}
                  {past && r.decided_by_name && r.decided_at && !r.birthday ? (
                    <small>
                      {r.status === "cancelled" ? "Approved " : ""}by {r.decided_by_name}, {formatDay(dayOf(r.decided_at))}
                    </small>
                  ) : null}
                </td>
              </tr>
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

/** The same month as the team calendar, one line for each leave and birthday. */
export function LeaveTable({ month, onMonth, feed, error, chosen, ...rest }: LeaveCalendarProps & TableProps) {
  const { me } = useApp();
  const rows: Row[] | undefined = feed && [
    ...feed.leaves.map((l) => ({ ...l, birthday: false })),
    ...feed.birthdays.map((b) => ({
      ...b,
      id: `${b.employee_id} ${b.day}`,
      from_day: b.day,
      to_day: b.day,
      day_part: "full" as const,
      days: null,
      status: "approved" as const,
      birthday: true,
    })),
  ]
    // the feed also has days of the months around this one
    .filter((r) => r.employee_id !== me.id && monthOf(r.from_day) <= month && monthOf(r.to_day) >= month)
    .sort((a, b) => a.from_day.localeCompare(b.from_day) || a.employee_name.localeCompare(b.employee_name));

  return (
    <section className="lc" aria-label="Team leave table">
      <MonthHead month={month} onMonth={onMonth} weekdays={false} />
      <Rows rows={rows} error={error} empty="No one is on leave this month." chosen={chosen} {...rest} />
    </section>
  );
}

/** All leave the chosen people ever asked for, whatever became of it. With no one chosen it is the whole team's. */
export function HistoryTable({ names, chosen, toApprove, onChanged }: TableProps & { names: string[]; chosen: string[] }) {
  const { value, error } = useLoaded(`history ${stampOf(toApprove)}`, loadTeamHistory);
  // some people decide for others than their own team
  const others = toApprove.filter((l) => !value?.some((v) => v.id === l.id));
  const rows = value
    ?.concat(others)
    .filter((l) => !chosen.length || chosen.includes(l.employee_id))
    .map((l) => ({ ...l, birthday: l.leave_type === "birthday" }))
    // birthdays are credited a year ahead, and those are not history yet
    .filter((l) => !l.birthday || l.from_day <= today())
    .sort((a, b) => b.from_day.localeCompare(a.from_day));
  return (
    <section className="lc" aria-label="Leave history">
      <div className="lc-head">
        <h2 aria-live="polite">{names.length ? `Leave history of ${names.join(", ")}` : "Leave history of the team"}</h2>
      </div>
      <Rows past unnamed={chosen.length === 1} rows={rows} error={error} empty="No leave yet." toApprove={toApprove} onChanged={onChanged} />
    </section>
  );
}
