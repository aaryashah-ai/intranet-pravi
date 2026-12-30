"use client";

import { ReasonDialog } from "@/features/recruitment/dialogs/reason-dialogs";
import { approveLeave, approveWithdrawal, rejectLeave, rejectWithdrawal, type Leave } from "@/shared/api/leave";
import { today } from "@/shared/lib/format";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { asksToWithdraw, leaveDates, leaveDays } from "./leave-row";

/** What the person who decides can do with a request, or with a request to withdraw approved leave. */
export function useDecide(leave: Leave, onChanged: () => Promise<void>) {
  const { openDialog, run, checkNotifications } = useApp();
  const name = leave.employee_name ?? "";
  const dates = leaveDates(leave);
  const withdrawal = asksToWithdraw(leave) ? leave.withdrawal : null;
  const what = withdrawal ? `the withdrawal of ${name}'s leave` : `the leave of ${name}`;

  const approve = () =>
    void run(
      async () => {
        await (withdrawal ? approveWithdrawal(withdrawal.id) : approveLeave(leave.id));
        await onChanged();
        void checkNotifications();
      },
      withdrawal ? "Leave withdrawn" : "Leave approved",
    );
  // the days all come back, so the approver has to know whether they were worked
  const askFirst = () =>
    openDialog(
      <ConfirmDialog
        title={`Did ${name} work on these days?`}
        note={`This leave, ${dates}, has already started. Approving gives back all of it: ${leaveDays(leave).toLowerCase()}.`}
        confirmLabel="Yes, withdraw it"
        onConfirm={approve}
      />,
    );
  const reject = () =>
    openDialog(
      <ReasonDialog
        title={withdrawal ? "Reject this withdrawal?" : "Reject this leave?"}
        note={
          withdrawal
            ? `${name} keeps the leave, ${dates}. They can read your reason.`
            : `${name} asked for ${leaveDays(leave).toLowerCase()}, ${dates}. They can read your reason.`
        }
        label="Reason"
        submitLabel={withdrawal ? "Reject withdrawal" : "Reject leave"}
        done={withdrawal ? "Withdrawal rejected" : "Leave rejected"}
        onSave={async (reason) => {
          await (withdrawal ? rejectWithdrawal(withdrawal.id, reason) : rejectLeave(leave.id, reason));
          await onChanged();
        }}
      />,
    );

  // approving the withdrawal of leave that has started needs a question first
  const started = !!withdrawal && leave.from_day <= today();
  return { what, dates, reject, started, approve: started ? askFirst : approve };
}

/** Approve and Reject, for the person who decides. */
export function DecideButtons({ leave, onChanged, className }: { leave: Leave; onChanged: () => Promise<void>; className?: string }) {
  const { what, dates, approve, reject } = useDecide(leave, onChanged);
  return (
    <>
      <Button
        variant="primary"
        className={className}
        aria-label={`Approve ${what}, ${dates}`}
        onClick={approve}
      >
        Approve
      </Button>
      <Button variant="danger" className={className} aria-label={`Reject ${what}, ${dates}`} onClick={reject}>
        Reject
      </Button>
    </>
  );
}
