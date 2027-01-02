"use client";

import { Check, Pencil, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { findOptions, type Option, type Question, type TaskCard } from "@/shared/api/assistant";
import { isDay } from "@/shared/lib/days";
import { Avatar } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { DateField } from "@/shared/ui/date-field";
import { inputClass, textareaClass } from "@/shared/ui/field";
import { useAssistant, useDraft } from "../assistant-provider";
import { Rows } from "./data-cards";

const ENDED = { cancelled: "Cancelled. Nothing was changed.", expired: "This was open for too long. Start again." };
/** Questions about a person get their initials. */
const PEOPLE = ["candidate", "interviewers", "interview", "tell"];
/** From this many options on there is a search box. */
const MANY = 8;

/** One task: what is known, the next question, and at the end the button that does it. */
export function TaskView({ card }: { card: TaskCard }) {
  const { answer, confirm, cancel } = useAssistant();
  const [busy, setBusy] = useState<string | null>(null);
  const during = async (name: string, work: () => Promise<void>) => {
    setBusy(name);
    await work();
    setBusy(null);
  };
  if (card.status !== "open")
    return (
      <section className="card">
        <h3>{card.title}</h3>
        <Rows rows={card.filled} />
        {card.status === "done" ? (
          <p className="done">
            <Check aria-hidden className="size-4" strokeWidth={2.4} />
            <span>{card.result?.message ?? "Done."}</span>
            {card.result ? <Link href={card.result.href}>Open</Link> : null}
          </p>
        ) : (
          <p className="aside">{ENDED[card.status]}</p>
        )}
      </section>
    );
  const { question, confirm: ready } = card;
  return (
    <section className="card" aria-busy={busy !== null}>
      <h3>{card.title}</h3>
      {card.filled.length ? (
        <dl className="rows edit">
          {card.filled.map(({ key, label, value }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{value}</dd>
              <button type="button" aria-label={`Change: ${label}`} title="Change" disabled={busy !== null} onClick={() => void during(key, () => answer(card, key, null))}>
                <Pencil aria-hidden className="size-3.5" strokeWidth={1.8} />
              </button>
            </div>
          ))}
        </dl>
      ) : null}
      {ready ? <Rows rows={ready.rows} /> : null}
      {card.note ? <p className="note" role="status">{card.note}</p> : null}
      {ready?.warnings.map((text) => <p key={text} className="note">{text}</p>)}
      {question ? (
        // a new question starts empty
        <QuestionView
          key={`${question.key} ${card.version}`}
          cardId={card.id}
          draft={`${card.id} ${question.key} ${card.version}`}
          question={question}
          busy={busy !== null}
          onAnswer={(value) => void during("answer", () => answer(card, question.key, value))}
        />
      ) : null}
      <footer>
        <Button disabled={busy !== null} onClick={() => void during("cancel", () => cancel(card))}>
          {ready?.danger ? "Keep It" : "Cancel"}
        </Button>
        {ready ? (
          <Button variant={ready.danger ? "destructive" : "primary"} className={ready.danger ? undefined : "go"} busy={busy === "confirm"} disabled={busy !== null} onClick={() => void during("confirm", () => confirm(card))}>
            {ready.button}
          </Button>
        ) : null}
      </footer>
    </section>
  );
}

interface QuestionProps {
  cardId: string;
  /** The name its unsent answer is kept under. */
  draft: string;
  question: Question;
  busy: boolean;
  onAnswer: (value: string | string[]) => void;
}

function QuestionView({ cardId, draft, question, busy, onAnswer }: QuestionProps) {
  const { key, kind, most, skip, options, more } = question;
  const [chosen, setChosen] = useDraft<string[]>(`${draft} chosen`, []);
  const [text, setText] = useDraft(`${draft} text`, "");
  // a day or time that is not among the suggestions
  const [own, setOwn] = useState(!options.length || !!text);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Option[] | null>(null);
  useEffect(() => {
    if (!search.trim()) return;
    let current = true;
    const timer = window.setTimeout(() => {
      findOptions(cardId, key, search.trim()).then((value) => current && setFound(value), () => {});
    }, 200);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [cardId, key, search]);

  const shown = search.trim() && found ? found : options;
  const pick = (value: string) => {
    if (most === 1) return onAnswer(value);
    if (chosen.includes(value)) setChosen(chosen.filter((v) => v !== value));
    else if (chosen.length < most) setChosen([...chosen, value]);
  };
  return (
    <div className="question" role="group" aria-label={question.question}>
      <p>{question.question}</p>
      {kind === "choice" && (more || options.length > MANY) ? (
        <label className="search">
          <Search aria-hidden className="size-4" strokeWidth={1.8} />
          <input type="search" className={inputClass()} placeholder="Search" aria-label={`Search: ${question.label}`} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      ) : null}
      {kind !== "text" && shown.length ? (
        <div className={shown.some((o) => o.note) ? "options" : kind === "time" ? "times" : "chips"}>
          {shown.map(({ value, label, note }) => (
            <button key={value} type="button" disabled={busy} aria-pressed={most > 1 ? chosen.includes(value) : undefined} onClick={() => pick(value)}>
              {PEOPLE.includes(key) ? <Avatar name={label} size={34} /> : null}
              <span>
                {label}
                {note ? <small>{note}</small> : null}
              </span>
              {chosen.includes(value) ? <Check aria-hidden className="size-4" strokeWidth={2.4} /> : null}
            </button>
          ))}
        </div>
      ) : null}
      {kind === "choice" && !shown.length ? <p className="aside">Nothing fits.</p> : null}
      {most > 1 ? (
        <Button variant="primary" className="next" disabled={(!chosen.length && !skip) || busy} onClick={() => onAnswer(chosen)}>
          {chosen.length ? "Continue" : skip || "Continue"}
        </Button>
      ) : null}
      {(kind === "date" || kind === "time") && !own ? (
        <button type="button" className="more" onClick={() => setOwn(true)}>
          {kind === "date" ? "Choose Another Day" : "Choose Another Time"}
        </button>
      ) : null}
      {kind === "date" && own ? (
        <div className="own">
          <DateField label="Another day" value={text} onChange={setText} />
          <Button variant="primary" className="next" disabled={!isDay(text) || busy} onClick={() => onAnswer(text)}>Continue</Button>
        </div>
      ) : null}
      {kind === "time" && own ? (
        <div className="own">
          <label>
            Another time
            <input type="time" className={inputClass()} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <Button variant="primary" className="next" disabled={!text || busy} onClick={() => onAnswer(text)}>Continue</Button>
        </div>
      ) : null}
      {kind === "text" ? (
        <>
          <textarea rows={3} maxLength={2000} aria-label={question.question} className={textareaClass} value={text} onChange={(e) => setText(e.target.value)} />
          <Button variant="primary" className="next" disabled={!text.trim() || busy} onClick={() => onAnswer(text.trim())}>Continue</Button>
        </>
      ) : null}
    </div>
  );
}
