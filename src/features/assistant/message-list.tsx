"use client";

import { ArrowRight, ArrowUpRight, CalendarDays, Hourglass, ListChecks, MessageCircle, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useApp } from "@/shared/store/app-store";
import type { Card, Message } from "@/shared/api/assistant";
import { useAssistant } from "./assistant-provider";
import { FactsView, ListView } from "./cards/data-cards";
import { SummaryView } from "./cards/summary-card";
import { TaskView } from "./cards/task-card";
import { SarthiMark } from "./sarthi-mark";

/** A picture for a suggestion, by what it is about. */
const PICTURES = [
  { words: /interview|candidate/i, Picture: Users },
  { words: /left|balance/i, Picture: Hourglass },
  { words: /leave/i, Picture: CalendarDays },
  { words: /pending|to-do/i, Picture: ListChecks },
];
const pictureOf = (text: string) => PICTURES.find(({ words }) => words.test(text))?.Picture ?? MessageCircle;

export function MessageList() {
  const { me } = useApp();
  const { status, messages, step, ask } = useAssistant();
  const list = useRef<HTMLDivElement>(null);
  const follows = useRef(true);
  const placed = useRef(0);
  const questions = messages.filter((message) => message.role === "user").length;
  useEffect(() => {
    follows.current = true;
  }, [questions]);
  // Follows the answer until its question reaches the top, so a long answer is read from its start. A task is
  // followed to its end, where the next question is. Scrolling away stops this until the next question.
  useEffect(() => {
    const box = list.current;
    if (!box || !follows.current) return;
    const question = [...box.querySelectorAll(".mine")].at(-1);
    const task = messages.at(-1)?.cards.some((card) => card.type === "task" && card.status === "open");
    box.scrollTop =
      task || !question
        ? box.scrollHeight
        : box.scrollTop + question.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
    placed.current = box.scrollTop;
  }, [messages, step]);
  return (
    <div
      ref={list}
      className="pv-ask-list"
      onScroll={({ currentTarget: box }) => {
        const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        follows.current = atEnd || Math.abs(box.scrollTop - placed.current) < 3;
      }}
    >
      {messages.length ? null : (
        <div className="hello">
          <h3>
            Hi {me.name.split(" ")[0]}, what can I <em>do for you?</em>
          </h3>
          {status?.suggestions.length ? (
            <ul aria-label="Try asking">
              {status.suggestions.map((text) => {
                const Picture = pictureOf(text);
                return (
                  <li key={text}>
                    <button type="button" onClick={() => ask(text)}>
                      <i aria-hidden><Picture className="size-[18px]" strokeWidth={1.9} /></i>
                      {text}
                      <ArrowRight aria-hidden className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      )}
      {messages.map((message, i) => (
        <MessageView key={i} message={message} writing={step !== null && i === messages.length - 1} />
      ))}
      <p role="status" className="step">
        {step ? <Working key={step} step={step} /> : null}
      </p>
    </div>
  );
}

/** What it does now. After a while it says that it still works, as a free AI sometimes has to wait its turn. */
function Working({ step }: { step: string }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLong(true), 7000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <SarthiMark working size={24} />
      <span>{long ? "Still working on it" : step}</span>
    </>
  );
}

function MessageView({ message, writing }: { message: Message; writing: boolean }) {
  const { rate } = useAssistant();
  const { role, text, cards, sources, helpful, id } = message;
  if (role === "user") return <p className="mine">{text}</p>;
  return (
    <div className="answer">
      {/* only text: links come from the backend below, and pictures would load from other sites */}
      {text ? (
        <div className="pv-md">
          <ReactMarkdown disallowedElements={["img", "a"]} unwrapDisallowed>{text}</ReactMarkdown>
        </div>
      ) : null}
      {cards.map((card, i) => <CardView key={i} card={card} />)}
      {sources.length ? (
        <p className="sources">
          {sources.map(({ label, href }) => <Link key={href + label} href={href}>{label}<ArrowUpRight aria-hidden className="size-3.5" /></Link>)}
        </p>
      ) : null}
      {writing || !text || id.startsWith("new-") ? null : (
        <p className="rate">
          <button type="button" aria-label="Helpful" aria-pressed={helpful === true} onClick={() => rate(message, true)}><ThumbsUp className="size-3.5" /></button>
          <button type="button" aria-label="Not helpful" aria-pressed={helpful === false} onClick={() => rate(message, false)}><ThumbsDown className="size-3.5" /></button>
        </p>
      )}
    </div>
  );
}

function CardView({ card }: { card: Card }) {
  switch (card.type) {
    case "task":
      return <TaskView card={card} />;
    case "list":
      return <ListView card={card} />;
    case "facts":
      return <FactsView card={card} />;
    case "summary":
      return <SummaryView card={card} />;
  }
}
