"use client";

import { Minimize2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { dayOf, formatDate, timeOf } from "@/shared/lib/format";
import { namesOf } from "@/shared/lib/people";
import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { useFocusTrap } from "@/shared/ui/dialog";
import { Markdown } from "@/shared/ui/markdown";
import { PillGroup } from "@/shared/ui/pill-group";
import { RoundBadge } from "./badges";

/** Answers that speak against the candidate are red. */
export const AGAINST = ["Disagree", "Strongly Disagree", "No"];

interface FeedbackFullScreenProps {
  candidate: Candidate;
  /** The round to start at. Only rounds whose feedback this person may read are offered. */
  roundId: string;
}

/** The submitted form on the whole screen, in the order the interviewer filled it in. */
export function FeedbackFullScreen({ candidate, roundId }: FeedbackFullScreenProps) {
  const { openDialog } = useApp();
  const [shown, setShown] = useState(roundId);
  const page = useRef<HTMLDivElement>(null);
  const trapFocus = useFocusTrap(page);
  const titleId = useId();
  const rounds = candidate.rounds.filter((r) => r.feedback);
  const round = rounds.find((r) => r.id === shown) ?? rounds[0];
  const feedback = round?.feedback;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) openDialog(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openDialog]);

  if (!round || !feedback) return null;
  const about = [
    ["Candidate", candidate.name],
    ["Job", candidate.jobTitle],
    ["Interviewer", namesOf(round.interviewerIds)],
    ["Round", round.number],
    ["Date", formatDate(dayOf(round.startsAt))],
    ["Time", `${timeOf(round.startsAt)} to ${timeOf(round.endsAt)}`],
  ];
  const answers: [label: string, answer: ReactNode][] = [
    ...feedback.answers.map((a): [string, ReactNode] => [
      a.label,
      !a.value ? "–" : a.written ? <Markdown text={a.value} /> : <b data-against={AGAINST.includes(a.value) ? "" : undefined}>{a.value}</b>,
    ]),
    ...(feedback.note ? [["Overall", <Markdown key="overall" text={feedback.note} />] as [string, ReactNode]] : []),
    ["Verdict", <b key="verdict" data-against={feedback.result === "Rejected" ? "" : undefined}>{feedback.result}</b>],
  ];
  return (
    <motion.div
      ref={page}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={trapFocus}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      className="pv-full"
    >
      <header>
        <h2 id={titleId}>Interview feedback</h2>
        <RoundBadge round={round} />
        {rounds.length > 1 ? (
          <PillGroup
            label="Round"
            value={round.id}
            options={rounds.map((r) => ({ value: r.id, label: `Round ${r.number}` }))}
            onChange={(id) => {
              setShown(id);
              page.current?.scrollTo({ top: 0 });
            }}
          />
        ) : null}
        <Button onClick={() => openDialog(null)} className="ml-auto">
          <Minimize2 className="size-4" />
          Exit full screen
        </Button>
      </header>
      <div className="sheet">
        <dl className="about">
          {about.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {feedback.confidential ? <p className="hint">Confidential. Please do not share it.</p> : null}
        {feedback.average === null ? null : (
          <p className="hint">
            Average rating <b>{feedback.average}</b> out of 5
          </p>
        )}
        <ol>
          {answers.map(([label, answer], i) => (
            <li key={`${round.id}-${i}`}>
              <h3>
                <span>{i + 1}.</span>
                {label}
              </h3>
              <div>{answer}</div>
            </li>
          ))}
        </ol>
      </div>
    </motion.div>
  );
}
