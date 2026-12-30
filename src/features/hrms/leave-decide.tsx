"use client";

import { ReasonDialog } from "@/features/recruitment/dialogs/reason-dialogs";
import { approveLeave, rejectLeave, type Leave } from "@/shared/api/leave";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { leaveDates, leaveDays } from "./leave-row";

/** Approve and Reject, for the person who decides this request. */
export function DecideButtons({ leave, onChanged, className }: { leave: Leave; onChanged: () => Promise<void>; className?: string }) {
  const { openDialog, run, checkNotifications } = useApp();
  const name = leave.employee_name ?? "";
  const approve = () =>
    run(async () => {
      await approveLeave(leave.id);
      await onChanged();
      void checkNotifications();
    }, "Leave approved");
  return (
    <>
      <Button variant="primary" className={className} aria-label={`Approve the leave of ${name}, ${leaveDates(leave)}`} onClick={() => void approve()}>
        Approve
      </Button>
      <Button
        variant="danger"
        className={className}
        aria-label={`Reject the leave of ${name}, ${leaveDates(leave)}`}
        onClick={() =>
          openDialog(
            <ReasonDialog
              title="Reject this leave?"
              note={`${name} asked for ${leaveDays(leave).toLowerCase()}, ${leaveDates(leave)}. They can read your reason.`}
              label="Reason"
              submitLabel="Reject leave"
              done="Leave rejected"
              onSave={async (reason) => {
                await rejectLeave(leave.id, reason);
                await onChanged();
              }}
            />,
          )
        }
      >
        Reject
      </Button>
    </>
  );
}
