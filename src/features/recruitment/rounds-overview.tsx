"use client";

import { Maximize2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Markdown } from "@/shared/ui/markdown";
import { PillGroup } from "@/shared/ui/pill-group";
import { Tag } from "@/shared/ui/tag";
import { isStaff } from "@/shared/lib/access";
import { askForAccess, MEETING_NAMES } from "@/shared/api/recruitment";
import { dayOf, formatDate, timeOf } from "@/shared/lib/format";
import { namesOf, personOf } from "@/shared/lib/people";
import { currentRound, isMyRound, isPrivate, sharedWith } from "@/shared/lib/selectors";
import { stepLabel } from "@/shared/lib/stages";
import type { Candidate, Feedback, Round } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { RoundBadge } from "./badges";
import { Facts } from "./facts";
import { AGAINST, FeedbackFullScreen } from "./feedback-full-screen";
import { InterviewEmails } from "./interview-emails";
import { RoundActions } from "./round-actions";

const WAITING = "waiting";

interface RoundsOverviewProps {
  candidate: Candidate;
  /** The round to start at. Left out, it is the one they are in. */
  first?: Round;
}

/** The interview rounds of one candidate with their feedback, one at a time. The round they wait for comes last. */
export function RoundsOverview({ candidate, first }: RoundsOverviewProps) {
  const { step, round, rounds } = candidate;
  const isWaiting = step === "schedule_pending" && !!round;
  const [chosen, setChosen] = useState<string | null>(null);
  const options = [
    ...rounds.map((r) => ({ value: r.id, label: `Round ${r.number}` })),
    ...(isWaiting ? [{ value: WAITING, label: `Round ${round}` }] : []),
  ];
  // the first round to show, until another one is picked. A round that was cancelled meanwhile is gone.
  const usual = first ?? currentRound(candidate) ?? rounds.at(-1);
  const selected = options.some((o) => o.value === chosen) ? chosen! : (usual?.id ?? WAITING);
  const shown = rounds.find((r) => r.id === selected);
  return (
    <div className="pv-rounds">
      {options.length > 1 ? (
        <div className="pick">
          <span>Feedback form</span>
          <PillGroup label="Feedback form" value={selected} options={options} onChange={setChosen} />
        </div>
      ) : null}
      {shown ? (
        <RoundDetails key={shown.id} candidate={candidate} round={shown} />
      ) : isWaiting ? (
        <article>
          <header>
            <h3>Round {round}</h3>
          </header>
          <p className="note">{stepLabel(step)}. The form appears here once the interview is booked.</p>
        </article>
      ) : null}
    </div>
  );
}

function RoundDetails({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { me, openDialog } = useApp();
  const { feedback, skip } = round;
  const staff = isStaff(me);
  const shared = sharedWith(round);
  return (
    <article>
      <header>
        <h3>Round {round.number}</h3>
        <span className="tags">
          {feedback?.confidential || isPrivate(round) ? <Tag>Confidential</Tag> : null}
          <RoundBadge round={round} />
        </span>
        {staff || isMyRound(round, me) ? (
          <div className="btns">
            <RoundActions candidate={candidate} round={round} />
          </div>
        ) : null}
      </header>
      <Facts
        rows={[
          ["Interviewers", namesOf(round.interviewerIds)],
          ["Date", formatDate(dayOf(round.startsAt))],
          ["Time", `${timeOf(round.startsAt)} to ${timeOf(round.endsAt)}`],
          ["Held on", MEETING_NAMES[round.provider]],
          [
            "Meeting",
            round.link && !feedback && (
              <a href={round.link} target="_blank" rel="noreferrer" className="pv-link">
                Join the meeting
              </a>
            ),
          ],
          ["Invitation", round.invite === "failed" && staff && <span className="text-(--st-danger)">Did not go out</span>],
          ["Feedback", !round.feedbackNeeded && !feedback && "Not needed for this round"],
          ["Also open to", shared.length > 0 && namesOf(shared)],
          ["Emails", round.emails.length > 0 && <InterviewEmails candidate={candidate} round={round} />, "wide"],
          ["Why feedback is not needed", skip?.status === "excused" && skip.reason, "wide"],
        ]}
      />
      {feedback ? (
        <FeedbackSheet
          feedback={feedback}
          onFullScreen={() => openDialog(<FeedbackFullScreen candidate={candidate} roundId={round.id} />)}
        />
      ) : isPrivate(round) ? <AskForAccess candidate={candidate} round={round} /> : null}
    </article>
  );
}

/** The submitted form: short answers in a list, then the written ones, each under its own heading. */
function FeedbackSheet({ feedback, onFullScreen }: { feedback: Feedback; onFullScreen: () => void }) {
  const short = feedback.answers.filter((a) => !a.written);
  const written = [
    ...feedback.answers.filter((a) => a.written),
    ...(feedback.note ? [{ label: "Overall", value: feedback.note }] : []),
  ];
  return (
    <div className="fb">
      <div className="top">
        <h4>
          Feedback
          {feedback.average === null ? null : (
            <span>
              Average rating <b>{feedback.average}</b> out of 5
            </span>
          )}
        </h4>
        <Button onClick={onFullScreen}>
          <Maximize2 className="size-4" />
          Full screen
        </Button>
      </div>
      {short.length ? (
        <dl className="short">
          {short.map((answer, i) => (
            <div key={i}>
              <dt>{answer.label}</dt>
              <dd data-against={AGAINST.includes(answer.value) ? "" : undefined}>{answer.value || "–"}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {written.length ? (
        <dl className="long">
          {written.map((answer, i) => (
            <div key={i}>
              <dt>{answer.label}</dt>
              <dd>{answer.value ? <Markdown text={answer.value} /> : "–"}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

/** The hiring manager and the interviewer's manager may ask to read confidential feedback. */
function AskForAccess({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { data, me, run } = useApp();
  const [asked, setAsked] = useState(false);
  const isManager =
    data.jobs.find((j) => j.id === candidate.jobId)?.managerId === me.id ||
    round.interviewerIds.some((id) => personOf(id)?.managerId === me.id);
  if (!isManager) return <p className="note">Only HR and the interviewers can read this feedback.</p>;
  if (asked) return <p className="note">You asked HR to read this feedback. They will let you know.</p>;
  const ask = async () => setAsked(await run(() => askForAccess(round), "Request sent to HR", "Sending your request…"));
  return (
    <div className="note">
      <Button onClick={ask}>Ask HR to read it</Button>
    </div>
  );
}
