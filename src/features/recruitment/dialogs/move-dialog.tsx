"use client";

import { moveCandidates, type Move } from "@/shared/api/recruitment";
import { plural } from "@/shared/lib/format";
import { stepLabel } from "@/shared/lib/stages";
import type { Candidate } from "@/shared/lib/types";
import { useRefresh } from "../use-refresh";
import { ReasonDialog } from "./reason-dialogs";

/** Moves that ask for a word of explanation. The others happen at once. */
export type ExplainedMove = Extract<Move, "rejected" | "on_hold" | "withdrawn" | "back">;

interface MoveText {
  title: (who: string) => string;
  note?: string;
  submitLabel: string;
  done: (who: string) => string;
  /** A reason has to be given. */
  needsReason?: boolean;
}

const MOVES: Record<ExplainedMove, MoveText> = {
  rejected: {
    title: (who) => `Reject ${who}?`,
    note: "No email goes out unless you send one.",
    submitLabel: "Reject",
    done: (who) => `${who} rejected`,
    needsReason: true,
  },
  on_hold: {
    title: (who) => `Put ${who} on Hold?`,
    submitLabel: "Put on Hold",
    done: (who) => `${who} on hold`,
  },
  withdrawn: {
    title: (who) => `Mark ${who} as Withdrawn?`,
    note: "They leave this job and move to Not Selected.",
    submitLabel: "Mark as Withdrawn",
    done: (who) => `${who} marked as withdrawn`,
  },
  back: {
    title: (who) => `Reinstate ${who}?`,
    submitLabel: "Reinstate",
    done: (who) => `${who} reinstated`,
  },
};

export function MoveDialog({ people, move }: { people: Candidate[]; move: ExplainedMove }) {
  const refresh = useRefresh();
  const text = MOVES[move];
  const who = people.length === 1 ? people[0].name : plural(people.length, "person", "people");
  const returnsTo = move === "back" && people.length === 1 && people[0].leftStep;
  return (
    <ReasonDialog
      title={text.title(who)}
      note={returnsTo ? `Back to ${stepLabel(returnsTo, people[0].round)}.` : text.note}
      optional={!text.needsReason}
      destructive={move === "rejected"}
      submitLabel={text.submitLabel}
      done={text.done(who)}
      onSave={async (reason, requestId) => {
        await moveCandidates(requestId, people, move, reason);
        await refresh(people);
      }}
    />
  );
}
