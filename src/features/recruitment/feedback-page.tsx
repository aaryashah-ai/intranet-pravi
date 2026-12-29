"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { MarkdownField } from "@/shared/ui/markdown-field";
import { Tick } from "@/shared/ui/tick";
import { AGREEMENT } from "@/shared/config/options";
import { sendFeedback, type FeedbackDraft } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDay, timeOf } from "@/shared/lib/format";
import { namesOf } from "@/shared/lib/people";
import { isMyRound, needsFeedback } from "@/shared/lib/selectors";
import { candidateHref } from "@/shared/lib/stages";
import type { Candidate, Question, QuestionType, Round } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { OpenCandidate } from "./open-candidate";

/** The feedback form of one interview. Anyone who has nothing to fill in goes to the candidate instead. */
export function FeedbackPage({ interviewId }: { interviewId: string }) {
  const { data, me } = useApp();
  const candidate = data.candidates.find((c) => c.rounds.some((r) => r.id === interviewId));
  const round = candidate?.rounds.find((r) => r.id === interviewId);
  if (!candidate || !round || !isMyRound(round, me) || !needsFeedback(round)) return <OpenCandidate interviewId={interviewId} />;
  return <FeedbackForm key={round.id} candidate={candidate} round={round} />;
}

interface Choice {
  value: string;
  label: string;
}
const same = (value: string): Choice => ({ value, label: value });
const CHOICES: Record<Exclude<QuestionType, "written">, Choice[]> = {
  agreement: AGREEMENT.map(same),
  rating: [{ value: "5", label: "5 (strong)" }, same("4"), same("3"), same("2"), { value: "1", label: "1 (weak)" }],
  yes_no: ["Yes", "No"].map(same),
};
const VERDICTS: Choice[] = [
  { value: "cleared", label: "Yes, cleared" },
  { value: "rejected", label: "No, rejected" },
];

const answerOf = ({ type }: Question, value: string) =>
  type === "rating" ? Number(value) : type === "yes_no" ? value === "Yes" : value.trim();

interface Draft {
  /** By question id. */
  values: Record<string, string>;
  note: string;
  result: string;
  confidential: boolean;
}
const EMPTY: Draft = { values: {}, note: "", result: "", confidential: false };

/** Keeps what was typed until it is sent, so Back or a reload does not lose it. It goes when the tab closes. */
function useKeptDraft(key: string) {
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return { ...EMPTY, ...(JSON.parse(sessionStorage.getItem(key) ?? "{}") as Partial<Draft>) };
    } catch {
      return EMPTY;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // storage is off or full: the form still works
    }
  }, [key, draft]);
  return [draft, setDraft] as const;
}

/** embedded: inside the candidate's panel, which already has the way back. */
export function FeedbackForm({ candidate, round, embedded = false }: { candidate: Candidate; round: Round; embedded?: boolean }) {
  const { me, reloadCandidate } = useApp();
  const { busy, error, submit, requestId } = useSubmit();
  const storageKey = `feedback:${me.id}:${round.id}`;
  const [draft, setDraft] = useKeptDraft(storageKey);
  const [checked, setChecked] = useState(false);
  const { questions } = round;
  const change = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const setValue = (id: string, value: string) => setDraft((d) => ({ ...d, values: { ...d.values, [id]: value } }));

  const filled = [...questions.map((q) => draft.values[q.id] ?? ""), draft.note, draft.result].map((v) => !!v.trim());
  const done = filled.filter(Boolean).length;
  const problem = checked && done < filled.length ? "Some answers are missing." : error;
  const missing = (index: number) => checked && !filled[index];

  const send = () => {
    const first = filled.indexOf(false);
    if (first >= 0) {
      setChecked(true);
      document.getElementById(`item-${first}`)?.scrollIntoView({ block: "center" });
      return;
    }
    const feedback: FeedbackDraft = {
      answers: questions.map((q) => ({ question_id: q.id, value: answerOf(q, draft.values[q.id]) })),
      note: draft.note.trim(),
      result: draft.result as FeedbackDraft["result"],
      confidential: draft.confidential,
    };
    void submit(async () => {
      await sendFeedback(requestId(feedback), round, feedback);
      sessionStorage.removeItem(storageKey);
      // the round is complete after this, so the page moves on to the candidate
      await reloadCandidate(candidate.id);
    }, "Feedback sent to HR");
  };

  const day = dayOf(round.startsAt);
  const details = [
    ["Candidate", candidate.name],
    ["Job", candidate.jobTitle],
    ["Interviewer", namesOf(round.interviewerIds)],
    ["Round", round.number],
    ["Date", `${formatDay(day)} ${day.slice(0, 4)}`],
    ["Time", `${timeOf(round.startsAt)} to ${timeOf(round.endsAt)}`],
  ];

  return (
    // the panel stays open on a press outside once something is filled in
    <div className="pv-form" data-keep-open={done ? "" : undefined}>
      {embedded ? (
        <h2>Interview feedback</h2>
      ) : (
        <>
          <Link href={candidateHref(candidate)} className="pv-back">
            ← {candidate.name}
          </Link>
          <h1>Interview feedback</h1>
        </>
      )}
      <dl className="about">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) send();
        }}
      >
        <ol>
          {questions.map((question, i) => {
            const props = {
              label: question.label,
              value: draft.values[question.id] ?? "",
              onChange: (value: string) => setValue(question.id, value),
            };
            return (
              <Item key={question.id} index={i} label={question.label} missing={missing(i)}>
                {question.type === "written" ? <MarkdownField {...props} /> : <Choices {...props} choices={CHOICES[question.type]} />}
              </Item>
            );
          })}
          <Item index={questions.length} label="Overall" missing={missing(questions.length)}>
            <MarkdownField label="Overall" value={draft.note} onChange={(note) => change({ note })} />
          </Item>
          <Item index={questions.length + 1} label="Verdict" missing={missing(questions.length + 1)}>
            <Choices label="Verdict" value={draft.result} choices={VERDICTS} onChange={(result) => change({ result })} />
          </Item>
        </ol>
        <div className="ticks private">
          <Tick
            note="Only you, HR and admins can read it. Others need HR's permission."
            checked={draft.confidential}
            onChange={(e) => change({ confidential: e.target.checked })}
          >
            Keep confidential
          </Tick>
        </div>
        <div className="send">
          <p role="status">
            {problem ? <span className="text-(--st-danger)">{problem}</span> : `${done} of ${filled.length} answered`}
            <small>You cannot change it after sending.</small>
          </p>
          <Button type="submit" variant="primary" busy={busy}>
            Send feedback
          </Button>
        </div>
      </form>
    </div>
  );
}

interface ItemProps {
  index: number;
  label: string;
  missing: boolean;
  children: ReactNode;
}

function Item({ index, label, missing, children }: ItemProps) {
  return (
    <li id={`item-${index}`} className={cn(missing && "missing")}>
      <h3>
        <span>{index + 1}.</span>
        {label}
      </h3>
      {children}
      {missing ? <p className="pv-err">This one is missing.</p> : null}
    </li>
  );
}

interface ChoicesProps {
  label: string;
  value: string;
  choices: Choice[];
  onChange: (value: string) => void;
}

/** Tick boxes under each other. Only one can be ticked, so underneath they are radio buttons. */
function Choices({ label, value, choices, onChange }: ChoicesProps) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="ticks">
      {choices.map((choice) => (
        <Tick key={choice.value} type="radio" name={name} checked={value === choice.value} onChange={() => onChange(choice.value)}>
          {choice.label}
        </Tick>
      ))}
    </div>
  );
}
