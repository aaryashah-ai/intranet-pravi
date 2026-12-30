"use client";

import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Markdown } from "@/shared/ui/markdown";
import { Tag } from "@/shared/ui/tag";
import { isStaff } from "@/shared/lib/access";
import { askForAccess, MEETING_NAMES } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { formatMoment } from "@/shared/lib/format";
import { namesOf, personOf } from "@/shared/lib/people";
import { isMyRound, isPrivate, sharedWith } from "@/shared/lib/selectors";
import { stepLabel } from "@/shared/lib/stages";
import type { Candidate, Round } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { RoundBadge } from "./badges";
import { Facts } from "./facts";
import { InterviewEmails } from "./interview-emails";
import { RoundActions } from "./round-actions";

/** Every interview round of one candidate with its feedback. The round they wait for comes last. */
export function RoundsOverview({ candidate }: { candidate: Candidate }) {
  const { step, round, rounds } = candidate;
  return (
    <ol className="pv-rounds">
      {rounds.map((r) => (
        <RoundDetails key={r.id} candidate={candidate} round={r} />
      ))}
      {step === "schedule_pending" && round ? <RoundBox number={round} off text={stepLabel(step)} /> : null}
    </ol>
  );
}

interface RoundBoxProps {
  number: number;
  /** Faded, for a round with nothing to show yet. */
  off?: boolean;
  text?: string;
  badges?: ReactNode;
  children?: ReactNode;
}

function RoundBox({ number, off = false, text, badges, children }: RoundBoxProps) {
  return (
    <li className={cn(off && "off")}>
      <div className="top">
        <b>Round {number}</b>
        {badges}
      </div>
      {text ? <span>{text}</span> : null}
      {children}
    </li>
  );
}

function RoundDetails({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { me } = useApp();
  const { feedback, skip } = round;
  const staff = isStaff(me);
  const shared = sharedWith(round);
  return (
    <RoundBox
      number={round.number}
      badges={
        <span className="flex flex-wrap gap-1.5">
          {feedback?.confidential || isPrivate(round) ? <Tag>Confidential</Tag> : null}
          <RoundBadge round={round} />
        </span>
      }
    >
      <Facts
        rows={[
          ["With", namesOf(round.interviewerIds)],
          ["When", formatMoment(round.startsAt)],
          ["Where", MEETING_NAMES[round.provider]],
          [
            "Meeting",
            round.link && !feedback && (
              <a href={round.link} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Join the meeting
              </a>
            ),
          ],
          ["Invitation", round.invite === "failed" && staff && <span className="text-(--st-danger)">Did not go out</span>],
          ["Emails", round.emails.length > 0 && <InterviewEmails candidate={candidate} round={round} />],
          ["Not needed", skip?.status === "excused" && skip.reason],
          ["Feedback", !round.feedbackNeeded && !feedback && "Not needed for this round"],
          ["Also open to", shared.length > 0 && namesOf(shared)],
        ]}
      />
      {feedback ? (
        <div className="fb">
          {feedback.average === null ? null : <strong>{feedback.average}/5</strong>}
          {feedback.answers.length ? (
            <dl>
              {feedback.answers.map((answer, i) => (
                <div key={i} className={cn(answer.written && "long")}>
                  <dt>{answer.label}</dt>
                  <dd>{answer.written ? <Markdown text={answer.value} /> : answer.value || "–"}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {feedback.note ? (
            <dl>
              <div className="long">
                <dt>Overall</dt>
                <dd>
                  <Markdown text={feedback.note} />
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      ) : isPrivate(round) ? (
        <AskForAccess candidate={candidate} round={round} />
      ) : null}
      {staff || isMyRound(round, me) ? (
        <div className="btns">
          <RoundActions candidate={candidate} round={round} />
        </div>
      ) : null}
    </RoundBox>
  );
}

/** The hiring manager and the interviewer's manager may ask to read confidential feedback. */
function AskForAccess({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { data, me, run } = useApp();
  const isManager =
    data.jobs.find((j) => j.id === candidate.jobId)?.managerId === me.id ||
    round.interviewerIds.some((id) => personOf(id)?.managerId === me.id);
  if (!isManager) return <span>Only HR and the interviewers can read this feedback.</span>;
  return (
    <div className="btns">
      <Button onClick={() => void run(() => askForAccess(round), "Request sent to HR")}>Ask HR to read it</Button>
    </div>
  );
}
