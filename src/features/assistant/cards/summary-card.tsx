import Link from "next/link";
import type { SummaryCard, SummaryPoint } from "@/shared/api/assistant";
import { Rows } from "./data-cards";

const TONES = [
  { tone: "positive", title: "Positives" },
  { tone: "negative", title: "Negatives" },
] as const;

/** Written by the AI, except for the facts and the questions. Shown as plain text, each point with where it comes from. */
export function SummaryView({ card }: { card: SummaryCard }) {
  const ofFeedback = card.points.some((point) => point.tone);
  return (
    <section className="card">
      <h3><Link href={card.href}>{card.title}</Link></h3>
      <Rows rows={card.facts} />
      {ofFeedback ? (
        TONES.map(({ tone, title }) => <Bullets key={tone} title={title} points={card.points.filter((point) => point.tone === tone)} />)
      ) : card.points.length ? (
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
          <h4>Questions on Your Form</h4>
          <ul className="asked">{card.questions.map((text, i) => <li key={i}>{text}</li>)}</ul>
        </>
      ) : null}
      {card.notes.map((note) => <p key={note} className="aside">{note}</p>)}
      {card.points.length ? <p className="aside">Written by AI. Check the source before you decide.</p> : null}
    </section>
  );
}

/** One side of the feedback. The source is named only when the bullets come from more than one. */
function Bullets({ title, points }: { title: string; points: SummaryPoint[] }) {
  const several = new Set(points.map((point) => point.source)).size > 1;
  return (
    <>
      <h4>{title}</h4>
      {points.length ? (
        <ul className="asked">
          {points.map(({ text, source }, i) => (
            <li key={i} title={source}>
              {text}
              {several ? ` (${source})` : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="aside">None noted.</p>
      )}
    </>
  );
}
