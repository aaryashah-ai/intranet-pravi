"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as assistant from "@/shared/api/assistant";
import type { Ask, Card, Message, Status, SummaryKind, TaskCard } from "@/shared/api/assistant";
import { can } from "@/shared/lib/access";
import { DATA_CHANGED } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";

interface Assistant {
  /** Null while unknown, or when this person cannot use it. */
  status: Status | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  messages: Message[];
  /** What it is doing now, or null when it is not busy. */
  step: string | null;
  error: string;
  /** Asks the last question once more, when it got no answer. */
  retry: (() => void) | null;
  ask: (message: string) => void;
  /** Opens the panel with a summary. */
  summarise: (applicationId: string, kind: SummaryKind) => void;
  stop: () => void;
  answer: (card: TaskCard, key: string, value: string | string[] | null) => Promise<void>;
  confirm: (card: TaskCard) => Promise<void>;
  cancel: (card: TaskCard) => Promise<void>;
  rate: (message: Message, helpful: boolean) => void;
  /** Deletes this conversation and starts an empty one. */
  startNew: () => Promise<void>;
  /** What is typed or picked but not sent yet, so that closing the panel does not lose it. */
  drafts: Map<string, unknown>;
}

const AssistantContext = createContext<Assistant | null>(null);

export function useAssistant() {
  const value = useContext(AssistantContext);
  if (!value) throw new Error("useAssistant must be used inside <AssistantProvider>");
  return value;
}

/** Like useState, but the value is still there when the panel is opened again. */
export function useDraft<T>(key: string, empty: T) {
  const { drafts } = useAssistant();
  const [value, setValue] = useState(() => (drafts.has(key) ? (drafts.get(key) as T) : empty));
  const change = (next: T) => {
    drafts.set(key, next);
    setValue(next);
  };
  return [value, change] as const;
}

let lastKey = 0;
const newMessage = (role: Message["role"], text = ""): Message => ({
  id: `new-${++lastKey}`, role, text, cards: [], sources: [], helpful: null,
});
/** The candidate whose panel is open, so "this candidate" works. The backend checks who may see them. */
const candidateOnScreen = () => new URLSearchParams(window.location.search).get("candidate") ?? undefined;
const sameCard = (a: Card, b: Card) => a.type === "task" && b.type === "task" && a.id === b.id;

/** The conversation. It lives above the pages, so it stays while someone moves around, and ends when they sign out. */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const { me, reload, reloadCandidate, checkNotifications, toast } = useApp();
  const allowed = can(me, "assistant.create");
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState<{ title: string; body: Ask } | null>(null);
  const [conversationId, setConversationId] = useState<string>();
  const running = useRef<AbortController | null>(null);
  const [drafts] = useState(() => new Map<string, unknown>());

  useEffect(() => {
    if (!allowed) return;
    let current = true;
    // without an answer there is simply no icon
    void Promise.all([assistant.loadStatus(), assistant.loadConversation()]).then(
      ([state, { id, messages: earlier }]) => {
        if (!current) return;
        setConversationId(id ?? undefined);
        setMessages(earlier);
        setStatus(state);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [allowed]);
  useEffect(() => () => running.current?.abort(), []);

  /** Puts a card in the last message, or in the place it already has. */
  const place = useCallback((card: Card) => {
    setMessages((all) =>
      all.some((m) => m.cards.some((c) => sameCard(c, card)))
        ? all.map((m) => ({ ...m, cards: m.cards.map((c) => (sameCard(c, card) ? card : c)) }))
        : all.map((m, i) => (i === all.length - 1 ? { ...m, cards: [...m.cards, card] } : m)),
    );
  }, []);
  const changeLast = useCallback((change: (message: Message) => Message) => {
    setMessages((all) => all.map((m, i) => (i === all.length - 1 ? change(m) : m)));
  }, []);

  const send = useCallback(
    async (title: string, body: Ask) => {
      if (running.current) return;
      const control = new AbortController();
      running.current = control;
      setError("");
      setFailed(null);
      setStep("Thinking");
      setMessages((all) => [...all, newMessage("user", title), newMessage("assistant")]);
      let finished = false;
      try {
        await assistant.ask(
          { ...body, conversation_id: conversationId },
          (kind, data) => {
            if (control.signal.aborted) return;
            if (kind === "start") setConversationId((data as assistant.Events["start"]).conversation_id);
            else if (kind === "step") setStep((data as assistant.Events["step"]).text);
            else if (kind === "card") place(data as Card);
            else if (kind === "text") changeLast((m) => ({ ...m, text: m.text + (data as assistant.Events["text"]).text }));
            else if (kind === "error") {
              finished = true;
              setError((data as assistant.Events["error"]).message);
              setFailed({ title, body });
            } else if (kind === "done") {
              finished = true;
              const { message_id, sources, left } = data as assistant.Events["done"];
              changeLast((m) => ({ ...m, id: message_id ?? m.id, sources }));
              setStatus((s) => s && { ...s, left });
            }
          },
          control.signal,
        );
        if (!finished && !control.signal.aborted) {
          setError("The answer stopped halfway.");
          setFailed({ title, body });
        }
      } catch (problem) {
        if (!control.signal.aborted) {
          setError(errorText(problem));
          setFailed({ title, body });
        }
      } finally {
        if (running.current === control) {
          running.current = null;
          setStep(null);
        }
      }
    },
    [conversationId, place, changeLast],
  );

  const stop = useCallback(() => {
    running.current?.abort();
    running.current = null;
    setStep(null);
  }, []);

  const retry = useCallback(() => {
    if (!failed) return;
    // the question that got nothing leaves, and is asked anew
    setMessages((all) => (all.at(-1)?.role === "assistant" && !all.at(-1)?.text && !all.at(-1)?.cards.length ? all.slice(0, -2) : all));
    void send(failed.title, failed.body);
  }, [failed, send]);

  /** For everything with buttons: shows the new card, or what went wrong. */
  const update = useCallback(
    async (work: () => Promise<TaskCard>) => {
      setError("");
      setFailed(null);
      try {
        const card = await work();
        place(card);
        return card;
      } catch (problem) {
        setError(errorText(problem));
        return null;
      }
    },
    [place],
  );

  const startNew = useCallback(async () => {
    stop();
    setError("");
    setFailed(null);
    setMessages([]);
    setConversationId(undefined);
    try {
      await assistant.deleteConversation();
    } catch (problem) {
      setError(errorText(problem));
    }
  }, [stop]);

  const value = useMemo<Assistant>(
    () => ({
      status: allowed ? status : null,
      open, setOpen, messages, step, error, retry: failed && retry, stop, startNew, drafts,
      ask: (message) => void send(message, { message, application_id: candidateOnScreen() }),
      summarise: (applicationId, kind) => {
        setOpen(true);
        void send(TITLES[kind], { summary: { kind, application_id: applicationId } });
      },
      answer: async (card, key, answer) => {
        await update(() => assistant.answerCard(card.id, key, answer));
      },
      confirm: async (card) => {
        const now = await update(() => assistant.confirmCard(card));
        if (now?.status !== "done" || !now.result) return;
        toast(now.result.message);
        // what is on the screen behind the panel. Nobody is taken to another page
        const { changed, application_id: application } = now.result;
        window.dispatchEvent(new Event(DATA_CHANGED));
        void checkNotifications();
        await (changed === "recruitment" && application ? reloadCandidate(application) : reload()).catch(() => {});
      },
      cancel: async (card) => {
        await update(async () => {
          await assistant.cancelCard(card.id);
          return { ...card, status: "cancelled", question: null, confirm: null, note: "" };
        });
      },
      rate: (message, helpful) => {
        const next = message.helpful === helpful ? null : helpful;
        setMessages((all) => all.map((m) => (m.id === message.id ? { ...m, helpful: next } : m)));
        void assistant.rate(message.id, next).catch(() => {});
      },
    }),
    [allowed, status, open, messages, step, error, failed, retry, stop, startNew, drafts, send, update, toast, checkNotifications, reload, reloadCandidate],
  );
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

const TITLES: Record<SummaryKind, string> = {
  candidate: "Summarise this candidate",
  round: "Summarise the feedback of this round",
  rounds: "Summarise the feedback of all rounds",
  prepare: "Prepare me for this interview",
};
