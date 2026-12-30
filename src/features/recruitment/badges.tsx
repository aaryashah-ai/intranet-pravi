import { Check, TriangleExclamationPoint, X } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { isOver, isPrivate, isSkipPending } from "@/shared/lib/selectors";
import { stepLabel } from "@/shared/lib/stages";
import type { Candidate, Round, Step } from "@/shared/lib/types";

const LOST: Step[] = ["rejected", "offer_rejected", "did_not_join"];

/** Step of a candidate, with the interview round they are in. */
export function StepBadge({ candidate: { step, round, joinedAt } }: { candidate: Candidate }) {
  return (
    <Badge
      tone={LOST.includes(step) ? "danger" : "neutral"}
      icon={
        step === "accepted" ? (
          <Check strokeWidth={2.5} />
        ) : (
          <span className="mx-[3px] size-1.5 rounded-full bg-current opacity-70" />
        )
      }
    >
      {joinedAt ? "Joined" : stepLabel(step, round)}
    </Badge>
  );
}

/** Where an interview round stands. */
export function RoundBadge({ round }: { round: Round }) {
  if (round.feedback?.result === "Clarified, yes") return <Badge tone="warning">Clarified, yes</Badge>;
  if (round.feedback) {
    const cleared = round.feedback.result === "Cleared";
    return (
      <Badge tone={cleared ? "neutral" : "danger"} icon={cleared ? <Check strokeWidth={2.5} /> : <X strokeWidth={2.5} />}>
        {round.feedback.result}
      </Badge>
    );
  }
  if (round.skip?.status === "excused") return <Badge tone="neutral">Feedback not needed</Badge>;
  if (round.skip?.status === "approved") return <Badge tone="neutral">Feedback skipped</Badge>;
  if (!isOver(round)) return <Badge tone="neutral">Scheduled</Badge>;
  if (!round.feedbackNeeded && round.tookPlace) return <Badge tone="neutral">Feedback not needed</Badge>;
  if (isPrivate(round)) return <Badge tone="neutral">Feedback given</Badge>;
  if (round.tookPlace === null) return <Badge tone="warning">Conducted</Badge>;
  if (round.complete) return <Badge tone="neutral">Done</Badge>;
  return (
    <Badge tone="warning" icon={<TriangleExclamationPoint />}>
      {isSkipPending(round) ? "Skip requested" : "Feedback due"}
    </Badge>
  );
}
