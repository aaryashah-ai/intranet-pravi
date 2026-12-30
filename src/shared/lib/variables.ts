/** Variables in emails, such as {{job_title}}. The backend fills them in when an email is sent: see services/templates.py. */
import { asPlain } from "./formatting";
import type { Candidate, Job, Me } from "./types";

/** Filled in for each candidate. HR types the value of every other variable while sending. */
export const KNOWN: Record<string, string> = {
  candidate_name: "Candidate name",
  first_name: "First name",
  job_title: "Job title",
  department: "Department",
  job_location: "Job location",
  sender_name: "Sender's name",
};

const VARIABLE = /{{\s*([a-z][a-z0-9_]{0,39})\s*}}/g;

/** "joining_date" as people read it: "Joining date". */
export const labelOf = (key: string) => {
  const words = key.replace(/_+/g, " ").trim();
  return KNOWN[key] ?? words.charAt(0).toUpperCase() + words.slice(1);
};
/** The key for a name someone types, or "" when it has no letter to start with. */
export const keyOf = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+|_+$/g, "")
    .slice(0, 40)
    .replace(/_+$/, "");

export const variablesIn = (...texts: string[]) => [...new Set(texts.flatMap((text) => [...text.matchAll(VARIABLE)].map(([, key]) => key)))];
/** Those that HR has to type a value for. */
export const askedIn = (...texts: string[]) => variablesIn(...texts).filter((key) => !(key in KNOWN));

export type Values = Record<string, string>;

export const knownValues = (candidate: Candidate, jobs: Job[], me: Me): Values => {
  const job = jobs.find((j) => j.id === candidate.jobId);
  return {
    candidate_name: candidate.name,
    first_name: candidate.name.trim().split(/\s+/)[0],
    job_title: candidate.jobTitle,
    department: job?.department ?? "",
    job_location: job?.location ?? "",
    sender_name: me.name,
  };
};

const fill = (text: string, values: Values, write: (value: string) => string) =>
  text.replace(VARIABLE, (all, key: string) => (values[key]?.trim() ? write(values[key].trim()) : all));
/** Puts values into a subject. A variable without a value stays. */
export const filled = (text: string, values: Values) => fill(text, values, (value) => value);
/** The same for a message, which has formatting. */
export const filledBody = (text: string, values: Values) => fill(text, values, asPlain);

/* ---------- in the editor ---------- */

/** Part of a text in the editor, as Tiptap describes it. */
export interface Piece {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: Piece[];
}

/** Text with {{variables}} becomes text and tags. A tag keeps the bold or italic around it. */
export function withTags(piece: Piece): Piece {
  if (!piece.content) return piece;
  return {
    ...piece,
    content: piece.content.flatMap((part): Piece[] => {
      if (part.type !== "text") return [withTags(part)];
      const text = part.text ?? "";
      const parts: Piece[] = [];
      let at = 0;
      for (const match of text.matchAll(VARIABLE)) {
        if (match.index > at) parts.push({ ...part, text: text.slice(at, match.index) });
        parts.push({ type: "variable", attrs: { key: match[1] }, ...(part.marks ? { marks: part.marks } : {}) });
        at = match.index + match[0].length;
      }
      if (at < text.length) parts.push({ ...part, text: text.slice(at) });
      return parts;
    }),
  };
}

/** The way back, for saving. Neighbours with the same style are joined, so that bold does not end and start again. */
export function withoutTags(piece: Piece): Piece {
  if (!piece.content) return piece;
  const content: Piece[] = [];
  for (const part of piece.content) {
    const next: Piece = part.type === "variable" ? { type: "text", text: `{{${part.attrs?.key}}}`, marks: part.marks } : withoutTags(part);
    const last = content.at(-1);
    if (next.type === "text" && last?.type === "text" && JSON.stringify(last.marks ?? []) === JSON.stringify(next.marks ?? [])) {
      content[content.length - 1] = { ...last, text: `${last.text}${next.text}` };
    } else content.push(next);
  }
  return { ...piece, content };
}
