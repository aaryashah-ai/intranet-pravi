import { api, query, streamPost } from "./client";

const AI = "/api/v1/ai/";

export interface Link {
  label: string;
  href: string;
}
export interface Option {
  value: string;
  label: string;
  note: string;
}
export interface Question {
  key: string;
  label: string;
  question: string;
  kind: "choice" | "date" | "time" | "text";
  most: number;
  /** The button for choosing nothing. Empty when an answer is needed. */
  skip: string;
  options: Option[];
  /** Searching finds more than these options. */
  more: boolean;
}
export interface TaskCard {
  type: "task";
  id: string;
  task: string;
  title: string;
  status: "open" | "done" | "cancelled" | "expired";
  version: number;
  filled: { key: string; label: string; value: string; kind: string }[];
  question: Question | null;
  confirm: { button: string; danger: boolean; rows: Row[]; warnings: string[]; check: string } | null;
  note: string;
  result: { message: string; href: string; changed: "leave" | "recruitment"; application_id: string | null } | null;
}
export interface Row {
  label: string;
  value: string;
}
export interface ListItem {
  title: string;
  note: string;
  href: string;
  /** Only for pending work: what kind it is, and how many people it is about. */
  kind?: string;
  count?: number;
}
export interface ListCard {
  type: "list";
  title: string;
  items: ListItem[];
}
export interface FactsCard {
  type: "facts";
  title: string;
  rows: Row[];
  href?: string;
}
export interface SummaryPoint {
  heading: string;
  text: string;
  source: string;
  tone?: "positive" | "negative";
}
export interface SummaryCard {
  type: "summary";
  title: string;
  href: string;
  facts: Row[];
  /** A summary of feedback gives each point a tone, and no heading. */
  points: SummaryPoint[];
  questions: string[];
  notes: string[];
}
export type Card = TaskCard | ListCard | FactsCard | SummaryCard;

export interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  cards: Card[];
  sources: Link[];
  helpful: boolean | null;
}
export interface Conversation {
  /** Null until something is asked. */
  id: string | null;
  messages: Message[];
}
export interface Status {
  enabled: boolean;
  left: number;
  free_tier: boolean;
  /** Questions to start with. */
  suggestions: string[];
}
export type SummaryKind = "candidate" | "round" | "rounds" | "prepare";

export interface Ask {
  message?: string;
  summary?: { kind: SummaryKind; application_id: string };
  conversation_id?: string;
  /** The candidate on the screen. */
  application_id?: string;
}
/** What comes in while an answer is written. */
export interface Events {
  start: { conversation_id: string };
  step: { text: string };
  text: { text: string };
  card: Card;
  done: { message_id: string | null; sources: Link[]; left: number };
  error: { message: string };
}

export const loadStatus = () => api.get<Status>(`${AI}status/`);
/** Everybody has one conversation. */
export const loadConversation = () => api.get<Conversation>(`${AI}conversation/`);
export const deleteConversation = () => api.delete(`${AI}conversation/`);
export const rate = (messageId: string, helpful: boolean | null) => api.post(`${AI}messages/${messageId}/rating/`, { helpful });

export const ask = (
  body: Ask,
  on: <K extends keyof Events>(kind: K, data: Events[K]) => void,
  signal: AbortSignal,
) => streamPost(`${AI}chat/`, body, (kind, data) => on(kind as keyof Events, data as never), signal);

/** null asks the question again. */
export const answerCard = (id: string, key: string, value: string | string[] | null) =>
  api.patch<TaskCard>(`${AI}drafts/${id}/`, { key, value });
export const findOptions = (id: string, key: string, search: string) =>
  api.get<Option[]>(`${AI}drafts/${id}/options/${query({ key, search })}`);
/** Sends back what was on the card, so that nothing else can be confirmed. */
export const confirmCard = (card: TaskCard) =>
  api.post<TaskCard>(`${AI}drafts/${card.id}/confirm/`, { version: card.version, check: card.confirm!.check });
export const cancelCard = async (id: string) => {
  await api.delete(`${AI}drafts/${id}/`);
};
