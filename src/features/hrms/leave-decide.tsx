"use client";

import { useState } from "react";
import { ReasonDialog } from "@/features/recruitment/dialogs/reason-dialogs";
import { approveLeave, approvePart, approveWithdrawal, loadPolicy, previewPart, rejectLeave, rejectWithdrawal, type DayPart, type Leave } from "@/shared/api/leave";
import { addDays, formatNumber, today } from "@/shared/lib/format";
import { isWeekend, shortDay } from "@/shared/lib/month";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { OneAtATime } from "@/shared/ui/one-at-a-time";
import { TextField } from "@/shared/ui/field";
import { PillGroup } from "@/shared/ui/pill-group";
import { SelectField } from "@/shared/ui/select";
import { asksToWithdraw, leaveDates, leaveDays } from "./leave-row";

/** What the person who decides can do with a request, or with a request to withdraw approved leave. */
export function useDecide(leave: Leave, onChanged: () => Promise<void>) {
  const { openDialog, run, checkNotifications } = useApp();
  const name = leave.employee_name ?? "";
  const dates = leaveDates(leave);
  const withdrawal = asksToWithdraw(leave) ? leave.withdrawal : null;
  const what = withdrawal ? `the cancellation of ${name}'s leave` : `the leave of ${name}`;

  const approve = () =>
    run(
      async () => {
        await (withdrawal ? approveWithdrawal(withdrawal.id) : approveLeave(leave.id));
        await onChanged();
        void checkNotifications();
      },
      withdrawal ? "Leave cancelled" : "Leave approved",
      withdrawal ? "Cancelling the leave…" : "Approving the leave…",
    );
  // the days all come back, so the approver has to know whether they were worked
  const askFirst = () =>
    openDialog(
      <ConfirmDialog
        title={`Did ${name} Work on These Days?`}
        note={`This leave, ${dates}, has already started. Approving takes back all of it: ${leaveDays(leave).toLowerCase()}.`}
        confirmLabel="Yes, Cancel It"
        onConfirm={approve}
      />,
    );
  const reject = () =>
    openDialog(
      <ReasonDialog
        title={withdrawal ? "Reject This Cancellation?" : "Reject This Leave?"}
        note={
          withdrawal
            ? `${name} keeps the leave, ${dates}. They can read your reason.`
            : `${name} asked for ${leaveDays(leave).toLowerCase()}, ${dates}. They can read your reason.`
        }
        label="Reason"
        submitLabel={withdrawal ? "Reject Cancellation" : "Reject Leave"}
        done={withdrawal ? "Cancellation rejected" : "Leave rejected"}
        onSave={async (reason) => {
          await (withdrawal ? rejectWithdrawal(withdrawal.id, reason) : rejectLeave(leave.id, reason));
          await onChanged();
        }}
      />,
    );

  // approving the withdrawal of leave that has started needs a question first
  const started = !!withdrawal && leave.from_day <= today();
  const partly = () => openDialog(<PartDialog leave={leave} onChanged={onChanged} />);
  // part of a request is some of its days, or half of its one day. A half has nothing smaller in it.
  const days = Number(leave.days);
  // more than one day, a whole single day, or two halves of two days
  const splits = days > 1 || (days === 1 && (leave.from_day === leave.to_day || (leave.starts_midday && leave.ends_midday)));
  const mayPart = !withdrawal && leave.status === "pending" && splits;
  return { what, dates, reject, started, partly: mayPart ? partly : null, approve: started ? askFirst : approve };
}

/** Without weekly offs. Holidays are left to the backend, which counts the days. */
function workdaysOf({ from_day, to_day }: Leave, saturdaysOff: number[]) {
  const days: string[] = [];
  for (let day = from_day; day <= to_day; day = addDays(day, 1)) if (!isWeekend(day, saturdaysOff)) days.push(day);
  return days;
}

const HALVES = [
  { value: "first_half", label: "First half" },
  { value: "second_half", label: "Second half" },
];

interface PartProps {
  leave: Leave;
  onChanged: () => Promise<void>;
}

/** Approves only some of the days, or half of a single one. The rest is refused, so it needs a reason. */
function PartDialog(props: PartProps) {
  // which days can be chosen depends on the weekly off
  const { value: policy, error } = useLoaded("policy", loadPolicy);
  if (policy) return <PartForm {...props} days={workdaysOf(props.leave, policy.saturdays_off)} />;
  return (
    <Dialog title="Approve Part of This Leave">
      <p className="text-[13.5px] text-foreground/55">{error ?? "Loading…"}</p>
    </Dialog>
  );
}

function PartForm({ leave, onChanged, days }: PartProps & { days: string[] }) {
  const { checkNotifications } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const oneDay = leave.from_day === leave.to_day;
  const [from, setFrom] = useState(days[0]);
  const [to, setTo] = useState(oneDay ? days[0] : days[days.length - 2]);
  const [half, setHalf] = useState<DayPart>("first_half");
  const [reason, setReason] = useState("");
  const part = { from_day: from, to_day: to, ...(oneDay ? { day_part: half } : {}) };
  const all = !oneDay && from === days[0] && to === days[days.length - 1];
  const { value: count, error: problem } = useLoaded(`${from} ${to} ${half}`, () => previewPart(leave.id, part));
  const name = leave.employee_name ?? "";
  const options = (list: string[]) => list.map((day) => ({ value: day, label: shortDay(day) }));

  const save = () => {
    if (all) return setError("Those are all the days. Close this and press Approve instead.");
    if (!reason.trim()) return setError(`Say why the ${oneDay ? "other half is" : "other days are"} not approved.`);
    void submit(async () => {
      await approvePart(leave.id, part, reason.trim());
      await onChanged();
      void checkNotifications();
    }, "Leave approved in part");
  };
  return (
    <Dialog title="Approve Part of This Leave" note={`${name} asked for ${leaveDays(leave).toLowerCase()}, ${leaveDates(leave)}.`}>
      <DialogForm submitLabel="Approve Part" error={error || problem} busy={busy} onSubmit={save}>
        {oneDay ? (
          <div>
            <p className="mb-2 text-[13px] font-medium">Half to approve</p>
            <PillGroup label="Half to approve" value={half} options={HALVES} onChange={(value) => setHalf(value as DayPart)} />
          </div>
        ) : (
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            required
            label="First day to approve"
            value={from}
            options={options(days)}
            onChange={(day) => {
              setFrom(day);
              if (day > to) setTo(day);
            }}
          />
          <SelectField label="Last day to approve" required value={to} options={options(days.filter((day) => day >= from))} onChange={setTo} />
        </div>
        )}
        <p aria-live="polite" className="min-h-5 text-[13.5px] font-medium">
          {count && !all
            ? `Approves ${leaveDays({ days: count.working_days, unpaid_days: count.unpaid_days }).toLowerCase()} and refuses ${
                oneDay ? "the other half" : formatNumber(Number(leave.days) - Number(count.working_days))
              }.`
            : ""}
        </p>
        <TextField required label={`Why not the ${oneDay ? "other half" : "other days"}? ${name} can read this`} value={reason} onChange={setReason} />
      </DialogForm>
    </Dialog>
  );
}

/** Approve and Reject, for the person who decides. */
export function DecideButtons({ leave, onChanged, className }: { leave: Leave; onChanged: () => Promise<void>; className?: string }) {
  const { what, dates, approve, partly, reject } = useDecide(leave, onChanged);
  return (
    <OneAtATime>
      <Button
        variant="primary"
        className={className}
        aria-label={`Approve ${what}, ${dates}`}
        onClick={approve}
      >
        Approve
      </Button>
      {partly ? (
        <Button className={className} aria-label={`Approve part of ${what}, ${dates}`} onClick={partly}>
          Approve Part
        </Button>
      ) : null}
      <Button variant="danger" className={className} aria-label={`Reject ${what}, ${dates}`} onClick={reject}>
        Reject
      </Button>
    </OneAtATime>
  );
}
