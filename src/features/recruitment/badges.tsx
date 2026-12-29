import { Check, TriangleExclamationPoint, X } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { isOver, isPrivate, isSkipPending } from "@/shared/lib/selectors";
import { stageLabelOf } from "@/shared/lib/stages";
import type { Candidate, Round } from "@/shared/lib/types";

/** Stage of a candidate, with the name of the interview round they are in. */
export function StageBadge({ candidate }: { candidate: Candidate }) {
  const { stage } = candidate;
  return (
    <Badge
      tone={stage === "Rejected" ? "danger" : "neutral"}
      icon={
        stage === "Offer" || stage === "Hired" ? (
          <Check strokeWidth={2.5} />
        ) : (
          <span className="mx-[3px] size-1.5 rounded-full bg-current opacity-70" />
        )
      }
    >
      {stageLabelOf(candidate)}
    </Badge>
  );
}

/** Where an interview round stands. */
export function RoundBadge({ round }: { round: Round }) {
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
  if (isPrivate(round)) return <Badge tone="neutral">Feedback given</Badge>;
  if (round.complete) return <Badge tone="neutral">Done</Badge>;
  return (
    <Badge tone="warning" icon={<TriangleExclamationPoint />}>
      {isSkipPending(round) ? "Skip requested" : "Feedback due"}
    </Badge>
  );
}
