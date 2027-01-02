"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { answerApproval, askApproval } from "@/shared/api/recruitment";
import { plural } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import type { Candidate } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { useRefresh } from "../use-refresh";
import { managerOf, NO_REVIEWERS } from "./assign-dialog";
import { PersonField } from "./person-field";
import { ReasonDialog } from "./reason-dialogs";

/** HR picks who has to approve these people before round 1 is scheduled. Also used to change that person. */
export function ApprovalDialog({ people }: { people: Candidate[] }) {
  const { data } = useApp();
  const refresh = useRefresh();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const one = people.length === 1 ? people[0] : null;
  const asked = one?.approval === "pending" ? one.approverId : null;
  const options = data.reviewers.filter((id) => id !== asked);
  const [approver, setApprover] = useState(() => options.find((id) => id === managerOf(data, people[0])) ?? "");

  const save = () => {
    if (!approver) return setError("Choose who approves.");
    const ids = people.map((c) => c.id);
    void submit(
      async () => {
        await askApproval(requestId([ids, approver]), ids, approver);
        await refresh(people);
      },
      `${one ? one.name : plural(people.length, "candidate")} sent to ${nameOf(approver)} for approval`,
    );
  };

  return (
    <Dialog title={asked ? "Change Approver" : "Send for Approval"} note={one ? one.name : plural(people.length, "candidate")}>
      {options.length ? (
        <DialogForm submitLabel={asked ? "Change Approver" : "Send"} error={error} busy={busy} onSubmit={save}>
          <PersonField label="Who approves the interview?" required value={approver} onChange={setApprover} people={options} />
          <p className="text-[13.5px] text-foreground/60">
            {asked ? `${nameOf(asked)} no longer has to answer.` : "Round 1 can be scheduled once they approve."}
          </p>
        </DialogForm>
      ) : (
        <p className="text-[14px]">{data.reviewers.length ? "Nobody else can approve." : NO_REVIEWERS}</p>
      )}
    </Dialog>
  );
}

/** The approver says no. HR sees the reason and decides what happens next. */
export function NotApprovedDialog({ candidate }: { candidate: Candidate }) {
  const refresh = useRefresh();
  return (
    <ReasonDialog
      title={`Do Not Approve ${candidate.name}?`}
      note="They go back to HR, who sees your reason."
      submitLabel="Do Not Approve"
      destructive
      done="HR will decide what comes next"
      onSave={async (reason, id) => {
        await answerApproval(id, candidate.id, "declined", reason);
        await refresh([candidate]);
      }}
    />
  );
}
