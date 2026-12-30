"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextAreaField } from "@/shared/ui/field";
import { askToSkip, cancelInterview, confirmInterview, decideSkip, excuseFeedback } from "@/shared/api/recruitment";
import { formatMoment } from "@/shared/lib/format";
import { namesOf } from "@/shared/lib/people";
import { stepLabel } from "@/shared/lib/stages";
import type { Candidate, Round } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

interface ReasonDialogProps {
  title: string;
  note?: string;
  /** "Reason", unless something else is asked. */
  label?: string;
  placeholder?: string;
  submitLabel: string;
  /** Message at the top of the screen once it is saved. */
  done: string;
  /** It can be saved without a reason. */
  optional?: boolean;
  /** It turns someone down. */
  destructive?: boolean;
  onSave: (reason: string, requestId: string) => Promise<unknown>;
}

/** Pop-up that asks for one written reason. */
export function ReasonDialog({
  title,
  note,
  label = "Reason",
  placeholder,
  submitLabel,
  done,
  optional = false,
  destructive,
  onSave,
}: ReasonDialogProps) {
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [reason, setReason] = useState("");
  const save = () => {
    const text = reason.trim();
    if (!text && !optional) return setError("Add a reason.");
    void submit(() => onSave(text, requestId(text)), done);
  };
  return (
    <Dialog title={title} note={note}>
      <DialogForm submitLabel={submitLabel} destructive={destructive} error={error} busy={busy} onSubmit={save}>
        <TextAreaField label={optional ? `${label} (optional)` : label} placeholder={placeholder} value={reason} onChange={setReason} />
      </DialogForm>
    </Dialog>
  );
}

interface RoundDialogProps {
  candidate: Candidate;
  round: Round;
}

/** Interviewer says why there will be no feedback. */
export function SkipDialog({ candidate, round }: RoundDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title="Ask to skip feedback"
      note="You keep getting the daily reminder until a super admin approves."
      placeholder="Candidate did not join the call"
      submitLabel="Send request"
      done="Skip request sent"
      onSave={async (reason, id) => {
        await askToSkip(id, round, reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

/** Super admin answers an interviewer who asked to skip feedback. */
export function DecideSkipDialog({ candidate, round, approve }: RoundDialogProps & { approve: boolean }) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title={approve ? "Approve the skip?" : "Ask for the feedback?"}
      note={
        approve
          ? "HR can decide without it."
          : `${namesOf(round.interviewerIds)} will be asked for feedback again.`
      }
      submitLabel={approve ? "Approve skip" : "Ask for feedback"}
      done={approve ? "Skip approved. Reminders stop." : "The interviewer will be asked for feedback"}
      onSave={async (reason) => {
        await decideSkip(round.skip!.id, approve, reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

/** Super admin says feedback is not needed. */
export function WaiveDialog({ candidate, round }: RoundDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title="Feedback not needed"
      note="HR can decide without it. This cannot be undone."
      label="Why?"
      placeholder="Candidate withdrew after the call"
      submitLabel="Waive feedback"
      done="Feedback waived"
      onSave={async (reason, id) => {
        await excuseFeedback(id, round, reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

/** The interview was booked but did not happen. */
export function NotHeldDialog({ candidate, round }: RoundDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title="The interview did not take place?"
      note={`${candidate.name} goes back to ${stepLabel("schedule_pending", round.number)}.`}
      optional
      submitLabel="Did not take place"
      done="Waiting to be scheduled again"
      onSave={async (reason, id) => {
        await confirmInterview(id, round, false, reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}

export function CancelInterviewDialog({ candidate, round }: RoundDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title={`Cancel round ${round.number}?`}
      note={`${candidate.name}, ${formatMoment(round.startsAt)}. The calendar invitation is withdrawn, and you can book the round again.`}
      submitLabel="Cancel interview"
      done="Interview cancelled"
      onSave={async (reason, id) => {
        await cancelInterview(id, round, reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}
