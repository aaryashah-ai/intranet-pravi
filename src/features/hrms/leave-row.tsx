"use client";

import { Check, Clock, Undo2, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { FOCUS_RING } from "@/shared/ui/styles";
import { ReasonDialog } from "@/features/recruitment/dialogs/reason-dialogs";
import { askToWithdraw, cancelLeave, type DayPart, type Leave, type LeaveDetail, type LeaveStatus, type SpecialDay, type Withdrawal } from "@/shared/api/leave";
import { isSuperAdmin } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { formatDay, formatNumber, plural, today } from "@/shared/lib/format";
import { shortDay } from "@/shared/lib/month";
import { useApp } from "@/shared/store/app-store";
import { DecideButtons } from "./leave-decide";
import { DocumentLinks } from "./leave-documents";

export const STATUS = { pending: "Pending", approved: "Approved", rejected: "Rejected", cancelled: "Withdrawn" };

/** Approved leave the person asked to withdraw, which nobody has decided yet. */
export const asksToWithdraw = (leave: { withdrawal?: Withdrawal | null }) => leave.withdrawal?.status === "pending";
/** Where leave stands, in a few words. */
export const statusOf = (leave: { status: LeaveStatus; escalated_at?: string | null; decided_at?: string | null; withdrawal?: Withdrawal | null }) =>
  asksToWithdraw(leave)
    ? leave.withdrawal?.escalated_at
      ? "Cancellation with HR"
      : "Cancellation pending"
    : leave.status === "pending" && leave.escalated_at
      ? "With HR"
      : // a request is withdrawn before anyone decides, and approved leave is cancelled
        leave.status === "cancelled" && leave.decided_at
        ? "Cancelled"
        : STATUS[leave.status];

/** For example "5 days (2 unpaid)". */
export const leaveDays = (leave: { days: string; unpaid_days?: string | null }) => {
  const [days, unpaid] = [Number(leave.days), Number(leave.unpaid_days ?? 0)];
  const count = days === 0.5 ? "Half a day" : days === 1 ? "1 day" : `${formatNumber(days)} days`;
  return unpaid ? `${count} (${unpaid === days ? "unpaid" : `${formatNumber(unpaid)} unpaid`})` : count;
};
/** What this leave is called. Ordinary leave has no name of its own: the leave policy calls it personal leave. */
export const leaveName = (leave: { leave_type_name?: string | null; unpaid_days?: string | null }) =>
  // teammates are not told the type, nor what is unpaid
  leave.leave_type_name ?? (leave.unpaid_days === null ? "Leave" : "Personal Leave");
/** What was asked for, when only part of it was approved. */
export const askedFor = (leave: Pick<Leave, "asked_from_day" | "asked_to_day" | "asked_days">) =>
  leave.asked_from_day && leave.asked_to_day && leave.asked_days
    ? `${leaveDays({ days: leave.asked_days })}, ${leaveDates({ from_day: leave.asked_from_day, to_day: leave.asked_to_day })}`
    : null;
/** What the days off on a date of one's own are called. */
export const SPECIAL_DAYS: Record<SpecialDay, string> = { birthday: "Birthday", anniversary: "Wedding anniversary" };
export const PARTS: Record<DayPart, string> = { full: "Full day", first_half: "First half", second_half: "Second half" };
export interface Dates extends Pick<Leave, "from_day" | "to_day"> {
  day_part?: DayPart | null;
  starts_midday?: boolean | null;
  ends_midday?: boolean | null;
}
/** withYear is for lists that go back more than a year. */
export const leaveDates = ({ from_day, to_day, day_part, starts_midday, ends_midday }: Dates, withYear = false) => {
  const [fromYear, toYear] = [from_day.slice(0, 4), to_day.slice(0, 4)];
  const last = formatDay(to_day) + (withYear ? ` ${toYear}` : "");
  if (day_part && day_part !== "full") return `${last}, ${PARTS[day_part].toLowerCase()}`;
  if (from_day === to_day) return last;
  const first = formatDay(from_day) + (withYear && fromYear !== toYear ? ` ${fromYear}` : "");
  return `${first}${starts_midday ? " (second half)" : ""} to ${last}${ends_midday ? " (first half)" : ""}`;
};

interface LeaveRowProps {
  leave: Leave | LeaveDetail;
  /** "decide" shows Approve and Reject, "cancel" lets the person withdraw their own request. */
  actions?: "decide" | "cancel";
  onChanged: () => Promise<void>;
}

/** The colour in leave.css and the icon of each status. */
const LOOKS: Record<LeaveStatus, [tone: string, icon: LucideIcon]> = {
  pending: ["wait", Clock],
  approved: ["ok", Check],
  rejected: ["no", X],
  cancelled: ["off", Undo2],
};

/** The dates as a page of a calendar, such as JAN 7–8. Leave across two months gets a page for each, such as DEC 30 and JAN 2. */
export function DateTile({ from_day, to_day }: Dates) {
  const [[fromDay, fromMonth], [toDay, toMonth]] = [formatDay(from_day).split(" "), formatDay(to_day).split(" ")];
  const page = (month: string, days: string) => (
    <div className="lq-tile" aria-hidden="true">
      <span>{month}</span>
      <b>{days}</b>
    </div>
  );
  if (fromMonth === toMonth) return page(fromMonth, from_day === to_day ? fromDay : `${fromDay}–${toDay}`);
  return (
    <div className="lq-two">
      {page(fromMonth, fromDay)}
      {page(toMonth, toDay)}
    </div>
  );
}

/** "Thu to Fri", with the days that are only half, and the year it starts in when that is not this one. */
const weekdays = ({ from_day, to_day, day_part, starts_midday, ends_midday }: Dates) => {
  const [first, last] = [from_day, to_day].map((day) => shortDay(day).split(" ")[0]);
  const half = day_part && day_part !== "full" ? `, ${PARTS[day_part].toLowerCase()}` : "";
  const halves = [starts_midday ? `${first} second half` : "", ends_midday ? `${last} first half` : ""].filter(Boolean).join(", ");
  const year = from_day.slice(0, 4);
  return `${from_day === to_day ? first : `${first} to ${last}`}${half}${year === today().slice(0, 4) ? "" : `, ${year}`}${halves && ` · ${halves}`}`;
};

/** One leave request, led by its dates. Whose it is stands above the list or in the heading of the page. */
export function LeaveRow({ leave, actions, onChanged }: LeaveRowProps) {
  const { me, openDialog, run, checkNotifications } = useApp();
  const detail = "reason" in leave ? leave : null;
  const what = `${leaveDays(leave)}, ${leaveDates(leave)}`;
  const asked = askedFor(leave);
  // unpaid days never came from the balance
  const goesBack = Number(leave.unpaid_days ?? 0) ? "The paid days go" : "The days go";

  const change = (work: () => Promise<unknown>, done: string, doing: string) =>
    run(async () => {
      await work();
      await onChanged();
      void checkNotifications();
    }, done, doing);
  const { withdrawal } = leave;
  const waiting = asksToWithdraw(leave);
  // someone else has to agree, and once it has started only HR takes it back
  const mayEnd = leave.status === "approved" && leave.leave_type === "leave" && !waiting && leave.from_day > today();
  const alone = isSuperAdmin(me); // needs no approval, also for ending it
  const special = leave.leave_type === "leave" ? null : `${SPECIAL_DAYS[leave.leave_type]} leave`;
  // a birthday or anniversary day they took themselves, and that has not come yet
  const ownDay = !!special && leave.status === "approved" && !leave.approver_id && leave.from_day > today();
  const [tone, Icon] = LOOKS[waiting ? "pending" : leave.status];
  const approver = (waiting ? withdrawal?.approver_name : leave.approver_name) ?? "";

  return (
    <article className="lq" data-tone={tone}>
      <DateTile {...leave} />
      <div className="lq-body">
        <div className="lq-head">
          <h3>
            <span className="sr-only">{leaveDates(leave, true)}: </span>
            {leaveDays(leave)}
          </h3>
          <span className="lq-status">
            <Icon aria-hidden="true" />
            {statusOf(leave)}
          </span>
        </div>
        <div className="lq-line">
          <p>
            {[special ?? leave.leave_type_name, weekdays(leave), !waiting && !leave.approver_id ? "No approval needed" : detail ? `Approver: ${approver}` : approver].filter(Boolean).join(" · ")}
          </p>
          {!detail ? (
            <Link href={`/leave/requests/${leave.id}`} className={cn("lq-more", FOCUS_RING)}>
              Details
            </Link>
          ) : null}
        </div>
        {detail?.reason ? <p>Reason: {detail.reason}</p> : null}
        {asked ? <p>Approved in part. Asked for {asked}.</p> : null}
        {detail?.cc_employees.length ? <p>Also told: {detail.cc_employees.map((p) => p.name).join(", ")}</p> : null}
        {detail?.applicant_available_balance !== undefined ? <p>Balance: {plural(Number(detail?.applicant_available_balance), "day")} left</p> : null}
        {detail?.decision_note ? <p>Note: {detail.decision_note}</p> : null}
        {waiting ? <p>Why cancel: {withdrawal?.reason}</p> : null}
        {withdrawal?.status === "rejected" && leave.status === "approved" ? (
          <p>Cancellation rejected: {withdrawal.decision_note}</p>
        ) : null}
        <DocumentLinks documents={leave.documents} />
        <div className="lq-acts">
          {actions === "decide" && (leave.status === "pending" || waiting) ? (
            <DecideButtons leave={leave} onChanged={onChanged} />
          ) : null}
          {actions === "cancel" && (leave.status === "pending" || (mayEnd && alone)) ? (
            <button
              type="button"
              className={cn("lq-end", FOCUS_RING)}
              onClick={() =>
                openDialog(
                  <ConfirmDialog
                    title={leave.status === "pending" ? "Withdraw Your Leave Request?" : "Cancel This Leave?"}
                    note={`${what}. ${goesBack} back to your balance.`}
                    confirmLabel={leave.status === "pending" ? "Withdraw Request" : "Cancel Leave"}
                    cancelLabel="Keep it"
                    onConfirm={() =>
                      leave.status === "pending"
                        ? change(() => cancelLeave(leave.id), "Request withdrawn", "Withdrawing the request…")
                        : change(() => cancelLeave(leave.id), "Leave cancelled", "Cancelling the leave…")
                    }
                  />,
                )
              }
            >
              {leave.status === "pending" ? "Withdraw Request" : "Cancel Leave"}
            </button>
          ) : null}
          {actions === "cancel" && ownDay ? (
            <button
              type="button"
              className={cn("lq-end", FOCUS_RING)}
              onClick={() =>
                openDialog(
                  <ConfirmDialog
                    title="Cancel This Leave?"
                    note={`${special}, ${leaveDates(leave)}. You can use it again on your birthday or anniversary.`}
                    confirmLabel="Cancel Leave"
                    cancelLabel="Keep it"
                    onConfirm={() => change(() => cancelLeave(leave.id), "Leave cancelled", "Cancelling the leave…")}
                  />,
                )
              }
            >
              Cancel Leave
            </button>
          ) : null}
          {actions === "cancel" && mayEnd && !alone ? (
            <button
              type="button"
              className={cn("lq-end", FOCUS_RING)}
              onClick={() =>
                openDialog(
                  <ReasonDialog
                    title="Ask to Cancel This Leave?"
                    note={`${what}. It stays approved until your approver agrees. ${goesBack} back to your balance then.`}
                    label="Reason"
                    submitLabel="Send Request"
                    done="Request to cancel sent"
                    onSave={async (reason) => {
                      await askToWithdraw(leave.id, reason);
                      await onChanged();
                    }}
                  />,
                )
              }
            >
              Ask to Cancel This Leave
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

