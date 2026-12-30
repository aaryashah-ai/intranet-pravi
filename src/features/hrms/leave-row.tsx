"use client";

import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { MUTED } from "@/shared/ui/styles";
import { Tag } from "@/shared/ui/tag";
import { cancelLeave, type DayPart, type Leave, type LeaveDetail } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { formatDay, formatNumber, plural, today, withInitials } from "@/shared/lib/format";
import { useApp } from "@/shared/store/app-store";
import { DecideButtons } from "./leave-decide";
import { AddDocument, DocumentLinks } from "./leave-documents";

export const STATUS = { pending: "Waiting", approved: "Approved", rejected: "Rejected", cancelled: "Withdrawn" };

export const leaveDays = (leave: Pick<Leave, "days">) =>
  Number(leave.days) === 0.5 ? "Half a day" : Number(leave.days) === 1 ? "1 day" : `${formatNumber(leave.days)} days`;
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
  const { openDialog, run, checkNotifications } = useApp();
  const name = leave.employee_name ?? "";
  const detail = "reason" in leave ? leave : null;
  const what = `${leaveDays(leave)}, ${leaveDates(leave)}`;

  const change = (work: () => Promise<unknown>, done: string) =>
    run(async () => {
      await work();
      await onChanged();
      void checkNotifications();
    }, done);
  // approved leave can be taken back until it starts
  const mayCancel = leave.status === "pending" || (leave.status === "approved" && leave.from_day > today());

  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <span {...withInitials(name)} className="text-[14px] font-medium">
          {name}
        </span>
        <Tag>{leave.status === "pending" && leave.escalated_at ? "With HR" : STATUS[leave.status]}</Tag>
      </div>
      <p className={cn("mt-0.5 text-[13px]", MUTED)}>
        {[leaveDays(leave), leaveDates(leave), detail?.reason].filter(Boolean).join(" · ")}
      </p>
      <p className={cn("text-[12.5px]", MUTED)}>
        Approver: {leave.approver_name}
        {detail?.cc_employees.length ? ` · CC ${detail.cc_employees.map((p) => p.name).join(", ")}` : ""}
        {detail?.applicant_available_balance === undefined
          ? ""
          : ` · ${plural(Number(detail.applicant_available_balance), "day")} left`}
      </p>
      {detail?.decision_note ? <p className="mt-1 text-[13px]">Note: {detail.decision_note}</p> : null}
      <DocumentLinks documents={leave.documents} />
      {actions === "cancel" ? <AddDocument leave={leave} onChanged={onChanged} /> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
        {actions === "decide" && leave.status === "pending" ? (
          <DecideButtons leave={leave} onChanged={onChanged} />
        ) : null}
        {actions === "cancel" && mayCancel ? (
          <Button
            variant="danger"
            onClick={() =>
              openDialog(
                <ConfirmDialog
                  title={leave.status === "approved" ? "Withdraw your approved leave?" : "Withdraw your leave request?"}
                  note={`${what}. The days go back to your balance.`}
                  confirmLabel="Withdraw leave"
                  cancelLabel="Keep it"
                  onConfirm={() => void change(() => cancelLeave(leave.id), "Leave withdrawn")}
                />,
              )
            }
          >
            {leave.status === "approved" ? "Withdraw leave" : "Withdraw request"}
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

