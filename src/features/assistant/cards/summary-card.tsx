import Link from "next/link";
import type { SummaryCard } from "@/shared/api/assistant";
import { Rows } from "./data-cards";

/** Written by the AI, except for the facts and the questions. Shown as plain text, each point with where it comes from. */
export function SummaryView({ card }: { card: SummaryCard }) {
  return (
    <section className="card">
      <h3><Link href={card.href}>{card.title}</Link></h3>
      <Rows rows={card.facts} />
      {card.points.length ? (
        <ul className="points">
          {card.points.map(({ heading, text, source }, i) => (
            <li key={i}>
              {heading ? <b>{heading}</b> : null}
              <p>
                {text} <span>{source}</span>
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {card.questions.length ? (
        <>
          <h4>Questions on your form</h4>
          <ul className="asked">{card.questions.map((text, i) => <li key={i}>{text}</li>)}</ul>
        </>
      ) : null}
      {card.notes.map((note) => <p key={note} className="aside">{note}</p>)}
      {card.points.length ? <p className="aside">Written by AI. Check the source before you decide.</p> : null}
    </section>
  );
}
