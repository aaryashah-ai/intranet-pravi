"use client";

import { decideHiring, setStage } from "@/shared/api/recruitment";
import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { ReasonDialog } from "./reason-dialogs";

/** What HR can decide about a candidate outside reviews, calls and interviews. */
export type Move = "offer" | "hired" | "declined" | "rejected" | "hold" | "interviewing" | "applied" | "reopen";

interface MoveText {
  title: (name: string) => string;
  note: string;
  submitLabel: string;
  done: (name: string) => string;
  /** Moves that explain themselves save this when nothing is typed. */
  fallback?: string;
}

const MOVES: Record<Move, MoveText> = {
  offer: {
    title: (name) => `Move ${name} to offer?`,
    note: "Every interview round is done.",
    submitLabel: "Move to offer",
    done: (name) => `${name} moved to offer`,
    fallback: "Cleared every round",
  },
  hired: {
    title: (name) => `Is ${name} hired?`,
    note: "They accepted the offer. This cannot be undone.",
    submitLabel: "Mark as hired",
    done: (name) => `${name} is hired`,
    fallback: "Accepted the offer",
  },
  declined: {
    title: (name) => `Did ${name} decline the offer?`,
    note: "They move to Not selected and leave this job.",
    submitLabel: "Offer declined",
    done: (name) => `${name} declined the offer`,
  },
  rejected: {
    title: (name) => `Reject ${name}?`,
    note: "They move to Not selected and leave this job. No email goes out unless you send one.",
    submitLabel: "Reject candidate",
    done: (name) => `${name} marked as rejected`,
  },
  hold: {
    title: (name) => `Put ${name} on hold?`,
    note: "Nothing happens until you bring them back.",
    submitLabel: "Put on hold",
    done: (name) => `${name} is on hold`,
  },
  interviewing: {
    title: (name) => `Bring ${name} back to interviews?`,
    note: "They continue with the round they had reached.",
    submitLabel: "Back to interviews",
    done: (name) => `${name} is back in interviews`,
    fallback: "Back from hold",
  },
  applied: {
    title: (name) => `Bring ${name} back?`,
    note: "Their resume goes to a reviewer again.",
    submitLabel: "Back to review",
    done: (name) => `${name} is back`,
    fallback: "Back from hold",
  },
  reopen: {
    title: (name) => `Consider ${name} again?`,
    note: "They move to On hold, and you can bring them back from there.",
    submitLabel: "Move to On hold",
    done: (name) => `${name} is on hold`,
  },
};

/** After the interviews start, the hiring decision has its own rules. */
const inHiring = ({ stage }: Candidate) => stage === "Interviewing" || stage === "Offer";

function save(candidate: Candidate, move: Move, reason: string) {
  const { id } = candidate;
  switch (move) {
    case "offer":
    case "hired":
    case "interviewing":
      return decideHiring(id, move, reason);
    case "declined":
      return decideHiring(id, "withdrawn", reason);
    case "rejected":
      return inHiring(candidate) ? decideHiring(id, "rejected", reason) : setStage(id, "rejected", reason);
    case "hold":
      return inHiring(candidate) ? decideHiring(id, "on_hold", reason) : setStage(id, "on_hold", reason);
    case "reopen":
      return setStage(id, "on_hold", reason);
    case "applied":
      return setStage(id, "applied", reason);
  }
}

export function StageDialog({ candidate, move }: { candidate: Candidate; move: Move }) {
  const { reloadCandidate } = useApp();
  const text = MOVES[move];
  return (
    <ReasonDialog
      title={text.title(candidate.name)}
      note={text.note}
      label={text.fallback ? "Note (optional)" : "Reason"}
      submitLabel={text.submitLabel}
      done={text.done(candidate.name)}
      fallback={text.fallback}
      onSave={async (reason) => {
        await save(candidate, move, reason);
        await reloadCandidate(candidate.id);
      }}
    />
  );
}
