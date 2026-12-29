"use client";

import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { can, canLogCalls, isStaff, isSuperAdmin } from "@/shared/lib/access";
import { decideReview, retryInvite, setConfidential, type CandidateFile } from "@/shared/api/recruitment";
import { isMyRound, isOver, isSkipPending, needsFeedback } from "@/shared/lib/selectors";
import { roundProgress } from "@/shared/lib/stages";
import type { Candidate, Round } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { AssignDialog } from "./dialogs/assign-dialog";
import { CallDialog } from "./dialogs/call-dialog";
import { CandidateEmailDialog } from "./dialogs/candidate-email-dialog";
import { OtherRoleDialog } from "./dialogs/other-role-dialog";
import { CancelInterviewDialog, SkipDialog, WaiveDialog } from "./dialogs/reason-dialogs";
import { ScheduleDialog } from "./dialogs/schedule-dialog";
import { ShareDialog } from "./dialogs/share-dialog";
import { StageDialog, type Move } from "./dialogs/stage-dialog";
import { useAfterReview } from "./use-after-review";

interface CandidateActionsProps {
  candidate: Candidate;
  file?: CandidateFile;
  /** Something changed that only the file shows, e.g. an email went out. */
  onChanged: () => void;
  /** Opens the form of one interview in place. */
  onGiveFeedback: (roundId: string) => void;
}

/** What this person can do next with a candidate. It depends on the stage and on who is looking. */
export function CandidateActions({ candidate, file, onChanged, onGiveFeedback }: CandidateActionsProps) {
  const { data, me, run, reloadCandidate, openDialog } = useApp();
  const afterReview = useAfterReview();
  const { name, stage, myReviewId } = candidate;
  const move = (to: Move) => openDialog(<StageDialog candidate={candidate} move={to} />);

  const decide = (shortlist: boolean) =>
    void run(
      async () => {
        await decideReview(myReviewId!, shortlist ? "shortlist" : "not_shortlist");
        afterReview(candidate);
        await reloadCandidate(candidate.id);
      },
      shortlist ? `${name} shortlisted` : `${name} not shortlisted`,
    );

  const buttons: ReactNode[] = [];
  const add = (label: string, onClick: () => void, variant?: "primary" | "danger") =>
    buttons.push(
      <Button key={label} variant={variant} onClick={onClick}>
        {label}
      </Button>,
    );

  /* ---------- reviewer ---------- */
  if (myReviewId) {
    add("Shortlist", () => decide(true), "primary");
    add(
      "Not shortlist",
      () =>
        openDialog(
          <ConfirmDialog
            title={`Not shortlist ${name}?`}
            note="They move to Not selected and leave this job."
            confirmLabel="Not shortlist"
            onConfirm={() => decide(false)}
          />,
        ),
      "danger",
    );
    add("Shortlist for another role", () => openDialog(<OtherRoleDialog candidate={candidate} />));
  }
  if ((stage === "Applied" || stage === "In review") && can(me, "reviews.assign")) {
    const label = stage === "Applied" ? "Assign reviewer" : "Change reviewer";
    add(label, () => openDialog(<AssignDialog candidates={[candidate]} />), stage === "Applied" ? "primary" : undefined);
  }

  /* ---------- interviewer ---------- */
  for (const round of candidate.rounds.filter((r) => isMyRound(r, me) && needsFeedback(r))) {
    add("Give feedback", () => onGiveFeedback(round.id), "primary");
    if (!isSkipPending(round)) add("Ask to skip feedback", () => openDialog(<SkipDialog candidate={candidate} round={round} />));
  }

  /* ---------- HR ---------- */
  if (isStaff(me)) {
    const { waiting, next, allDone } = roundProgress(data, candidate);
    const maySchedule = can(me, "interviews.schedule");
    const schedule = (round: number) =>
      add(`Schedule round ${round}`, () => openDialog(<ScheduleDialog candidate={candidate} />), "primary");

    if (stage === "Shortlisted" && data.config.screeningCall && canLogCalls(me)) {
      add("Fill call form", () => openDialog(<CallDialog candidate={candidate} />), "primary");
    }
    if (stage === "Screened" && data.config.rounds.length && maySchedule) schedule(1);
    if (stage === "Interviewing") {
      if (next && !waiting && maySchedule) schedule(next);
      const booked = candidate.rounds.at(-1);
      if (booked && !booked.complete && maySchedule) {
        add(
          isOver(booked) ? "Book interview again" : "Change interview",
          () => openDialog(<ScheduleDialog candidate={candidate} moving={booked} />),
          isOver(booked) ? undefined : "primary",
        );
      }
      if (allDone) add("Move to offer", () => move("offer"), "primary");
    }
    if (stage === "Offer") {
      add("Mark as hired", () => move("hired"), "primary");
      add("Offer declined", () => move("declined"), "danger");
    }
    if (stage === "On hold") {
      const started = candidate.rounds.length > 0;
      add(started ? "Back to interviews" : "Back to review", () => move(started ? "interviewing" : "applied"), "primary");
    }
    // one button for the email of the stage, until that kind has gone out
    const email = stage === "Rejected" ? "rejection" : stage === "On hold" ? "on_hold" : null;
    if (email && file && !file.emails.some((e) => (e.kind ?? "rejection") === email)) {
      add(
        email === "rejection" ? "Send rejection email" : "Send on-hold email",
        () => openDialog(<CandidateEmailDialog candidate={candidate} kind={email} onSent={onChanged} />),
        email === "rejection" ? "primary" : undefined,
      );
    }
    if (stage === "Rejected" || stage === "Withdrawn") add("Consider again", () => move("reopen"));
    if (!["On hold", "Hired", "Rejected", "Withdrawn"].includes(stage)) add("Put on hold", () => move("hold"));
    if (!["Offer", "Hired", "Rejected", "Withdrawn"].includes(stage) && !myReviewId) add("Reject", () => move("rejected"), "danger");
  }
  return buttons.length ? <div className="acts">{buttons}</div> : null;
}

/** Buttons on one interview round, for the people who run the interviews. */
export function RoundActions({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { me, openDialog, run, reloadCandidate } = useApp();
  const change = (work: () => Promise<unknown>, done: string) =>
    void run(async () => {
      await work();
      await reloadCandidate(candidate.id);
    }, done);

  if (round.feedback) {
    const { confidential } = round.feedback;
    if (!can(me, "feedback.confidential") && !isMyRound(round, me)) return null;
    return (
      <>
        <Button
          onClick={() => change(() => setConfidential(round, !confidential), confidential ? "Open to the panel" : "Marked confidential")}
        >
          {confidential ? "Make open to panel" : "Make confidential"}
        </Button>
        {confidential && can(me, "feedback.confidential") ? (
          <Button onClick={() => openDialog(<ShareDialog candidate={candidate} round={round} />)}>Give access</Button>
        ) : null}
      </>
    );
  }
  const isLast = candidate.rounds.at(-1)?.id === round.id;
  return (
    <>
      {round.invite === "failed" && can(me, "interviews.schedule") ? (
        <Button onClick={() => change(() => retryInvite(round), "Trying the invitation again")}>Send invitation again</Button>
      ) : null}
      {can(me, "interviews.schedule") && isLast && candidate.stage === "Interviewing" ? (
        <>
          <Button onClick={() => openDialog(<ScheduleDialog candidate={candidate} moving={round} />)}>
            {isOver(round) ? "Book again" : "Change interview"}
          </Button>
          <Button onClick={() => openDialog(<CancelInterviewDialog candidate={candidate} round={round} />)}>Cancel interview</Button>
        </>
      ) : null}
      {/* only a super admin who did not take the interview may say that feedback is not needed */}
      {isSuperAdmin(me) && !round.complete && !isMyRound(round, me) ? (
        <Button onClick={() => openDialog(<WaiveDialog candidate={candidate} round={round} />)}>Feedback not needed</Button>
      ) : null}
    </>
  );
}
