"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Markdown } from "@/shared/ui/markdown";
import { MarkdownField } from "@/shared/ui/markdown-field";
import { Tick } from "@/shared/ui/tick";
import { AGREEMENT } from "@/shared/config/options";
import { newRequestId } from "@/shared/api/client";
import { confirmInterview, sendFeedback, type FeedbackDraft } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDay, formatMoment, timeOf } from "@/shared/lib/format";
import { namesOf } from "@/shared/lib/people";
import { isMyRound, needsConfirmation, needsFeedback } from "@/shared/lib/selectors";
import { inPanel } from "@/shared/lib/candidate-panel";
import { candidateHref, jobHref } from "@/shared/lib/stages";
import type { Candidate, Question, QuestionType, Round } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { NotHeldDialog } from "./dialogs/reason-dialogs";
import { OpenCandidate } from "./open-candidate";

/** The feedback form of one interview. Anyone who has nothing to fill in goes to the candidate instead. */
export function FeedbackPage({ interviewId }: { interviewId: string }) {
  const { data, me } = useApp();
  const candidate = data.candidates.find((c) => c.rounds.some((r) => r.id === interviewId));
  const round = candidate?.rounds.find((r) => r.id === interviewId);
  const [started, setStarted] = useState<{ id: string; jobId: string; round: number } | null>(null);
  if (!candidate || !round || !isMyRound(round, me) || !(needsConfirmation(round) || needsFeedback(round))) {
    return started?.id === interviewId ? <NextFeedback {...started} /> : <OpenCandidate interviewId={interviewId} />;
  }
  if (started?.id !== interviewId) setStarted({ id: interviewId, jobId: candidate.jobId, round: round.number });
  if (needsConfirmation(round)) return <ConfirmFirst candidate={candidate} round={round} />;
  return <FeedbackForm key={round.id} candidate={candidate} round={round} />;
}

/** Done with this one: on to the round's pending feedback, with the next person who waits for theirs. */
function NextFeedback({ jobId, round }: { jobId: string; round: number }) {
  const { data, me } = useApp();
  const router = useRouter();
  const next = data.candidates.find(
    (c) =>
      c.jobId === jobId &&
      c.step === "feedback_pending" &&
      c.rounds.some((r) => r.number === round && c.round === round && isMyRound(r, me) && needsFeedback(r)),
  );
  const tab = jobHref(jobId, { step: "feedback_pending", round });
  const href = next ? inPanel(tab, next.id) : tab;
  useEffect(() => router.replace(href), [href, router]);
  return null;
}

/** The form opens once the interviewer says that the interview took place. */
function ConfirmFirst({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { run, reloadCandidate, openDialog } = useApp();
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    await run(async () => {
      await confirmInterview(newRequestId(), round, true);
      await reloadCandidate(candidate.id);
    });
    setBusy(false);
  };
  return (
    <div className="pv-form">
      <Link href={candidateHref(candidate)} className="pv-back">
        ← {candidate.name}
      </Link>
      <h1>Did the interview take place?</h1>
      <p className="mt-2 mb-5 text-[14px] text-foreground/60">
        {candidate.name}, round {round.number}, {formatMoment(round.startsAt)}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" busy={busy} onClick={() => void confirm()}>
          It took place
        </Button>
        <Button disabled={busy} onClick={() => openDialog(<NotHeldDialog candidate={candidate} round={round} />)}>
          It did not
        </Button>
      </div>
    </div>
  );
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
  // not sure
  { value: "clarified", label: "Clarified, yes" },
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
  const [preview, setPreview] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const shownAt = useRef(0);
  const { questions } = round;
  const change = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const setValue = (id: string, value: string) => setDraft((d) => ({ ...d, values: { ...d.values, [id]: value } }));

  const filled = [...questions.map((q) => draft.values[q.id] ?? ""), draft.note, draft.result].map((v) => !!v.trim());
  const done = filled.filter(Boolean).length;
  const problem = checked && done < filled.length ? "Some answers are missing." : error;
  const missing = (index: number) => checked && !filled[index];

  const show = (next: boolean) => {
    setPreview(next);
    shownAt.current = performance.now();
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  };
  /** The whole form is read once more before it goes out. */
  const review = () => {
    const first = filled.indexOf(false);
    if (first < 0) return show(true);
    setChecked(true);
    document.getElementById(`item-${first}`)?.scrollIntoView({ block: "center" });
  };
  const send = () => {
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

  const title = preview ? "Check your feedback" : "Interview feedback";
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
    <div ref={top} className="pv-form" data-keep-open={done ? "" : undefined}>
      {embedded ? (
        <h2>{title}</h2>
      ) : (
        <>
          <Link href={candidateHref(candidate)} className="pv-back">
            ← {candidate.name}
          </Link>
          <h1>{title}</h1>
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
          if (!preview) review();
          // Submit takes the place of Preview, so the second half of a double click must not send it
          else if (!busy && event.timeStamp - shownAt.current > 800) send();
        }}
      >
        {preview ? <Answers questions={questions} draft={draft} /> : null}
        <ol hidden={preview}>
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
        <div className="ticks private" hidden={preview}>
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
            {problem ? (
              <span className="text-(--st-danger)">{problem}</span>
            ) : preview ? (
              "You cannot change it after submitting."
            ) : (
              `${done} of ${filled.length} answered`
            )}
          </p>
          <div>
            {preview ? (
              <Button disabled={busy} onClick={() => show(false)}>
                Edit
              </Button>
            ) : null}
            <Button type="submit" variant="primary" busy={busy}>
              {preview ? "Submit feedback" : "Preview and submit"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** The finished form as HR will read it. */
function Answers({ questions, draft }: { questions: Question[]; draft: Draft }) {
  const labelOf = (choices: Choice[], value: string) => choices.find((c) => c.value === value)?.label ?? value;
  const rows: [label: string, answer: ReactNode][] = [
    ...questions.map((q): [string, ReactNode] => {
      const value = draft.values[q.id] ?? "";
      return [q.label, q.type === "written" ? <Markdown text={value} /> : <b>{labelOf(CHOICES[q.type], value)}</b>];
    }),
    ["Overall", <Markdown key="overall" text={draft.note} />],
    ["Verdict", <b key="verdict">{labelOf(VERDICTS, draft.result)}</b>],
    ["Keep confidential", draft.confidential ? "Yes. Only you, HR and admins can read it." : "No"],
  ];
  return (
    <ol className="answers">
      {rows.map(([label, answer], i) => (
        <li key={i}>
          <h3>
            <span>{i < rows.length - 1 ? `${i + 1}.` : ""}</span>
            {label}
          </h3>
          <div>{answer}</div>
        </li>
      ))}
    </ol>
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
