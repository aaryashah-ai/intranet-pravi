"use client";

import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { MUTED } from "@/shared/ui/styles";
import { Tag } from "@/shared/ui/tag";
import { ReasonDialog } from "@/features/recruitment/dialogs/reason-dialogs";
import { askToWithdraw, cancelLeave, type DayPart, type Leave, type LeaveDetail, type LeaveStatus, type SpecialDay, type Withdrawal } from "@/shared/api/leave";
import { isSuperAdmin } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { formatDay, formatNumber, plural, today, withInitials } from "@/shared/lib/format";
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
/** What this leave is called. Ordinary leave has no name of its own. */
export const leaveName = (leave: { leave_type_name?: string | null }) => leave.leave_type_name ?? "Leave";
/** What was asked for, when only part of it was approved. */
export const askedFor = (leave: Pick<Leave, "asked_from_day" | "asked_to_day" | "asked_days">) =>
  leave.asked_from_day && leave.asked_to_day && leave.asked_days
    ? `${leaveDays({ days: leave.asked_days })}, ${leaveDates({ from_day: leave.asked_from_day, to_day: leave.asked_to_day })}`
    : null;
/** What the days off on a date of one's own are called. */
export const SPECIAL_DAYS: Record<SpecialDay, string> = { birthday: "Birthday", anniversary: "Wedding anniversary" };
export const PARTS: Record<DayPart, string> = { full: "Full day", first_half: "First half", second_half: "Second half" };
interface Dates extends Pick<Leave, "from_day" | "to_day"> {
  day_part?: DayPart | null;
}
/** withYear is for lists that go back more than a year. */
export const leaveDates = ({ from_day, to_day, day_part }: Dates, withYear = false) => {
  const [fromYear, toYear] = [from_day.slice(0, 4), to_day.slice(0, 4)];
  const last = formatDay(to_day) + (withYear ? ` ${toYear}` : "");
  if (day_part && day_part !== "full") return `${last}, ${PARTS[day_part].toLowerCase()}`;
  if (from_day === to_day) return last;
  return `${formatDay(from_day)}${withYear && fromYear !== toYear ? ` ${fromYear}` : ""} to ${last}`;
};

interface LeaveRowProps {
  leave: Leave | LeaveDetail;
  /** "decide" shows Approve and Reject, "cancel" lets the person withdraw their own request. */
  actions?: "decide" | "cancel";
  onChanged: () => Promise<void>;
}

export function LeaveRow({ leave, actions, onChanged }: LeaveRowProps) {
  const { me, openDialog, run, checkNotifications } = useApp();
  const name = leave.employee_name ?? "";
  const detail = "reason" in leave ? leave : null;
  const what = `${leaveDays(leave)}, ${leaveDates(leave)}`;
  const asked = askedFor(leave);
  // unpaid days never came from the balance
  const goesBack = Number(leave.unpaid_days ?? 0) ? "The paid days go" : "The days go";

  const change = (work: () => Promise<unknown>, done: string) =>
    run(async () => {
      await work();
      await onChanged();
      void checkNotifications();
    }, done);
  const { withdrawal } = leave;
  const waiting = asksToWithdraw(leave);
  // someone else has to agree, and once it has started only HR takes it back
  const mayEnd = leave.status === "approved" && leave.leave_type === "leave" && !waiting && leave.from_day > today();
  const alone = isSuperAdmin(me); // needs no approval, also for ending it

  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <span {...withInitials(name)} className="text-[14px] font-medium">
          {name}
        </span>
        <Tag>{statusOf(leave)}</Tag>
      </div>
      <p className={cn("mt-0.5 text-[13px]", MUTED)}>
        {[leave.leave_type_name, leaveDays(leave), leaveDates(leave), detail?.reason].filter(Boolean).join(" · ")}
      </p>
      {asked ? <p className="mt-0.5 text-[13px]">Approved in part. Asked for {asked}.</p> : null}
      <p className={cn("text-[12.5px]", MUTED)}>
        {!waiting && !leave.approver_id ? "No approval needed" : `Approver: ${(waiting ? withdrawal?.approver_name : leave.approver_name) ?? ""}`}
        {detail?.cc_employees.length ? ` · CC ${detail.cc_employees.map((p) => p.name).join(", ")}` : ""}
        {detail?.applicant_available_balance === undefined
          ? ""
          : ` · ${plural(Number(detail.applicant_available_balance), "day")} left`}
      </p>
      {detail?.decision_note ? <p className="mt-1 text-[13px]">Note: {detail.decision_note}</p> : null}
      {waiting ? <p className="mt-1 text-[13px]">Why cancel: {withdrawal?.reason}</p> : null}
      {withdrawal?.status === "rejected" && leave.status === "approved" ? (
        <p className="mt-1 text-[13px]">Cancellation rejected: {withdrawal.decision_note}</p>
      ) : null}
      <DocumentLinks documents={leave.documents} />
      <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
        {actions === "decide" && (leave.status === "pending" || waiting) ? (
          <DecideButtons leave={leave} onChanged={onChanged} />
        ) : null}
        {actions === "cancel" && (leave.status === "pending" || (mayEnd && alone)) ? (
          <Button
            variant="danger"
            onClick={() =>
              openDialog(
                <ConfirmDialog
                  title={leave.status === "pending" ? "Withdraw your leave request?" : "Cancel this leave?"}
                  note={`${what}. ${goesBack} back to your balance.`}
                  confirmLabel={leave.status === "pending" ? "Withdraw request" : "Cancel leave"}
                  cancelLabel="Keep it"
                  onConfirm={() => void change(() => cancelLeave(leave.id), leave.status === "pending" ? "Request withdrawn" : "Leave cancelled")}
                />,
              )
            }
          >
            {leave.status === "pending" ? "Withdraw request" : "Cancel leave"}
          </Button>
        ) : null}
        {actions === "cancel" && mayEnd && !alone ? (
          <Button
            variant="danger"
            onClick={() =>
              openDialog(
                <ReasonDialog
                  title="Ask to cancel this leave?"
                  note={`${what}. It stays approved until your approver agrees. ${goesBack} back to your balance then.`}
                  label="Reason"
                  submitLabel="Send request"
                  done="Request to cancel sent"
                  onSave={async (reason) => {
                    await askToWithdraw(leave.id, reason);
                    await onChanged();
                  }}
                />,
              )
            }
          >
            Ask to cancel this leave
          </Button>
        ) : null}
        {!detail ? (
          <Link href={`/leave/requests/${leave.id}`} className="pv-link self-center">
            Details
          </Link>
        ) : null}
      </div>
    </div>
  );
}

