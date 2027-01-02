"use client";

import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { OneAtATime } from "@/shared/ui/one-at-a-time";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { setAccess } from "@/shared/api/recruitment";
import { nameOf, namesOf } from "@/shared/lib/people";
import { accessRequests, isMyRound, skipRequests, type CandidateRound } from "@/shared/lib/selectors";
import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { DecideSkipDialog } from "./dialogs/reason-dialogs";

/** Requests about this candidate to skip feedback, or to read confidential feedback. Shown only while there are any. */
export function CandidateRequests({ candidate: { id, jobId } }: { candidate: Candidate }) {
  const { data, me, run, reloadCandidate, openDialog } = useApp();
  const skips = can(me, "interviews.read") || isSuperAdmin(me) ? skipRequests(data, jobId).filter((x) => x.candidate.id === id) : [];
  const access = can(me, "confidential_feedback.update") ? accessRequests(data, jobId).filter((x) => x.candidate.id === id) : [];
  if (!skips.length && !access.length) return null;

  const decideAccess = ({ candidate, round }: CandidateRound, who: string, allow: boolean) =>
    run(
      async () => {
        await setAccess(round, who, allow ? "granted" : "declined");
        await reloadCandidate(candidate.id);
      },
      allow ? `${nameOf(who)} can now read it` : "Declined",
    );

  return (
    <section className="pv-requests" aria-label="Requests">
      {skips.map(({ candidate, round }) => (
        <RequestRow
          key={`skip-${round.id}`}
          title={`${namesOf(round.interviewerIds)} Asked to Skip Feedback on Round ${round.number}`}
          detail={round.skip?.reason}
        >
          {isSuperAdmin(me) && !isMyRound(round, me) ? (
            <>
              <Button variant="primary" onClick={() => openDialog(<DecideSkipDialog candidate={candidate} round={round} approve />)}>
                Approve Skip Request
              </Button>
              <Button onClick={() => openDialog(<DecideSkipDialog candidate={candidate} round={round} approve={false} />)}>
                Request Feedback
              </Button>
            </>
          ) : (
            <span className="pv-note">{isSuperAdmin(me) ? "Another super admin decides this." : "A super admin decides this."}</span>
          )}
        </RequestRow>
      ))}
      {access.map((item) => {
        const { round, who } = item;
        return (
          <RequestRow
            key={`access-${round.id}-${who}`}
            title={`${nameOf(who)} Asks to Read the Feedback on Round ${round.number}`}
            detail={`Interviewed by ${namesOf(round.interviewerIds)}`}
          >
            <Button variant="primary" onClick={() => decideAccess(item, who, true)}>
              Grant Access
            </Button>
            <Button onClick={() => decideAccess(item, who, false)}>Decline</Button>
          </RequestRow>
        );
      })}
    </section>
  );
}

function RequestRow({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <div>
      <p>
        <b>{title}</b>
        {detail}
      </p>
      <span>
        <OneAtATime>{children}</OneAtATime>
      </span>
    </div>
  );
}
