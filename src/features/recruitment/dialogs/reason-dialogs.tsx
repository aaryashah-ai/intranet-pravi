"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextAreaField } from "@/shared/ui/field";
import { askToSkip, cancelInterview, decideSkip, excuseFeedback } from "@/shared/api/recruitment";
import { formatMoment } from "@/shared/lib/format";
import { namesOf } from "@/shared/lib/people";
import type { Candidate, Round } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

interface ReasonDialogProps {
  title: string;
  note: string;
  label: string;
  placeholder?: string;
  submitLabel: string;
  /** Message at the top of the screen once it is saved. */
  done: string;
  /** Used when nothing is typed. Without it a reason is needed. */
  fallback?: string;
  onSave: (reason: string, requestId: string) => Promise<unknown>;
}

/** Pop-up that asks for one written reason. */
export function ReasonDialog({ title, note, label, placeholder, submitLabel, done, fallback, onSave }: ReasonDialogProps) {
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [reason, setReason] = useState("");
  const save = () => {
    const text = reason.trim() || fallback;
    if (!text) return setError("Add a reason.");
    void submit(() => onSave(text, requestId(text)), done);
  };
  return (
    <Dialog title={title} note={note}>
      <DialogForm submitLabel={submitLabel} error={error} busy={busy} onSubmit={save}>
        <TextAreaField label={label} placeholder={placeholder} value={reason} onChange={setReason} />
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
      label="Reason"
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
          ? "Reminders stop and the next round opens."
          : `${namesOf(round.interviewerIds)} will be asked for feedback again.`
      }
      label="Reason"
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
      note="The interviewer will not be asked or reminded, and the next round opens. This cannot be undone."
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

export function CancelInterviewDialog({ candidate, round }: RoundDialogProps) {
  const { reloadCandidate } = useApp();
  return (
    <ReasonDialog
      title={`Cancel round ${round.number}?`}
      note={`${candidate.name}, ${formatMoment(round.startsAt)}. The calendar invitation is withdrawn, and you can book the round again.`}
      label="Reason"
      submitLabel="Cancel interview"
      done="Interview cancelled"
      onSave={async (reason, id) => {
        await cancelInterview(id, round, reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}
