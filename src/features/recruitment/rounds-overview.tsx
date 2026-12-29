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
import { roundNumbers, roundProgress } from "@/shared/lib/stages";
import type { Candidate, Round } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { RoundBadge } from "./badges";
import { RoundActions } from "./candidate-actions";

/** Every interview round of one candidate with its feedback, including those still to come. */
export function RoundsOverview({ candidate }: { candidate: Candidate }) {
  const { data } = useApp();
  const { waiting, next } = roundProgress(data, candidate);
  const interviewing = candidate.stage === "Interviewing";

  return (
    <ol className="pv-rounds">
      {roundNumbers(data, [candidate]).map((number) => {
        const round = candidate.rounds.find((r) => r.number === number);
        if (round) return <RoundDetails key={number} candidate={candidate} round={round} />;
        let text = interviewing ? "Not scheduled" : "Not held";
        if (interviewing && number === next) text = waiting ? `Opens after round ${number - 1} feedback` : "Ready to schedule";
        return <RoundBox key={number} number={number} off text={text} />;
      })}
    </ol>
  );
}

interface RoundBoxProps {
  number: number;
  /** Faded, for a round with nothing to show yet. */
  off?: boolean;
  text: string;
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
      <span>{text}</span>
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
      text={namesOf(round.interviewerIds)}
      badges={
        <span className="flex flex-wrap gap-1.5">
          {feedback?.confidential || isPrivate(round) ? <Tag>Confidential</Tag> : null}
          <RoundBadge round={round} />
        </span>
      }
    >
      <span>
        {formatMoment(round.startsAt)} · {MEETING_NAMES[round.provider]}
      </span>
      {round.link && !feedback ? (
        <a href={round.link} target="_blank" rel="noreferrer" className="break-all underline underline-offset-2">
          Join the meeting
        </a>
      ) : null}
      {round.invite === "failed" && staff ? <span className="text-(--st-danger)">The calendar invitation did not go out.</span> : null}
      {skip?.status === "excused" ? <span>Not needed: {skip.reason}</span> : null}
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
      {shared.length ? <span>Also open to {namesOf(shared)}</span> : null}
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
