"use client";

import { Button } from "@/shared/ui/button";
import { can } from "@/shared/lib/access";
import { retryInvite, setConfidential } from "@/shared/api/recruitment";
import { isMyRound } from "@/shared/lib/selectors";
import type { Candidate, Round } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { ShareDialog } from "./dialogs/share-dialog";

/** Buttons that belong to one interview round. The next step is among the candidate's own buttons. */
export function RoundActions({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { me, openDialog, run, reloadCandidate } = useApp();
  const change = (work: () => Promise<unknown>, done: string) =>
    run(async () => {
      await work();
      await reloadCandidate(candidate.id);
    }, done);

  if (round.feedback) {
    const { confidential } = round.feedback;
    if (!can(me, "confidential_feedback.read") && !isMyRound(round, me)) return null;
    return (
      <>
        <Button
          onClick={() => change(() => setConfidential(round, !confidential), confidential ? "Open to the panel" : "Marked confidential")}
        >
          {confidential ? "Make Open to Panel" : "Make Confidential"}
        </Button>
        {confidential && can(me, "confidential_feedback.update") ? (
          <Button onClick={() => openDialog(<ShareDialog candidate={candidate} round={round} />)}>Give Access</Button>
        ) : null}
      </>
    );
  }
  if (round.invite !== "failed" || !can(me, "interviews.update")) return null;
  return <Button onClick={() => change(() => retryInvite(round), "Trying the invitation again")}>Send Invitation Again</Button>;
}
