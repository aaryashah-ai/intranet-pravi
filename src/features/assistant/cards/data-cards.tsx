"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CATEGORIES } from "@/features/recruitment/todo-categories";
import type { FactsCard, ListCard, ListItem, Row } from "@/shared/api/assistant";

const FEW = 5;

export function Rows({ rows }: { rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <dl className="rows">
      {rows.map(({ label, value }, i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Links({ items }: { items: ListItem[] }) {
  return (
    <ul className="links">
      {items.map(({ title, note, href }, i) => (
        <li key={i}>
          <Link href={href}>
            <b>{title}</b>
            <span>{note}</span>
            <ChevronRight aria-hidden className="size-4" strokeWidth={1.8} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const GROUPS: { label: string; color: string; kinds: readonly string[] }[] = [
  ...CATEGORIES,
  { label: "Leave Requests", color: "#5b6785", kinds: ["leave"] },
];
const sum = (items: ListItem[]) => items.reduce((total, { count = 1 }) => total + count, 0);

/** Pending work in the categories of the to-do on the overview. */
function WorkView({ card: { title, items } }: { card: ListCard }) {
  const groups = GROUPS.map((group) => ({ ...group, items: items.filter(({ kind = "" }) => group.kinds.includes(kind)) })).filter(
    (group) => group.items.length,
  );
  return (
    <section className="card">
      <h3>
        {title}
        <span>{sum(items)}</span>
      </h3>
      {groups.map(({ label, color, items: own }) => (
        <details key={label} className="group" open={groups.length === 1}>
          <summary>
            <s aria-hidden style={{ background: color }} />
            <b>{label}</b>
            <strong>{sum(own)}</strong>
            <ChevronDown aria-hidden className="size-4" strokeWidth={1.8} />
          </summary>
          <Links items={own} />
        </details>
      ))}
    </section>
  );
}

export function ListView({ card }: { card: ListCard }) {
  return card.items.some((item) => item.kind) ? <WorkView card={card} /> : <PlainList card={card} />;
}

function PlainList({ card: { title, items } }: { card: ListCard }) {
  const [all, setAll] = useState(false);
  return (
    <section className="card">
      <h3>
        {title}
        <span>{items.length}</span>
      </h3>
      <Links items={all ? items : items.slice(0, FEW)} />
      {!all && items.length > FEW ? (
        <button type="button" className="more" onClick={() => setAll(true)}>
          Show All {items.length}
        </button>
      ) : null}
    </section>
  );
}

export function FactsView({ card }: { card: FactsCard }) {
  return (
    <section className="card">
      <h3>{card.href ? <Link href={card.href}>{card.title}</Link> : card.title}</h3>
      <Rows rows={card.rows} />
    </section>
  );
}
