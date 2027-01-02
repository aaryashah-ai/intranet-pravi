import { joinerStep } from "@/features/onboarding/status";
import { can } from "@/shared/lib/access";
import { dayOf, formatDay, formatMoment, formatRupees, plural } from "@/shared/lib/format";
import { nameOf, namesOf } from "@/shared/lib/people";
import { currentRound, isPrivate, isSkipPending } from "@/shared/lib/selectors";
import { stepLabel } from "@/shared/lib/stages";
import type { Candidate, Me, Step } from "@/shared/lib/types";

/* ---------- who has the candidate now ---------- */
const HELD: Record<Step, string> = {
  applied: "Resume with",
  shortlist_pending: "Resume with",
  shortlisted: "Resume with",
  screening_pending: "Screening call with",
  screened: "Resume with",
  approval_pending: "Waiting for approval with",
  schedule_pending: "Scheduling with",
  scheduled: "Interview with",
  conducted: "To be confirmed by",
  feedback_pending: "Waiting for feedback from",
  feedback_submitted: "Waiting for decision from",
  call_pending: "Offer call with",
  called: "Offer email with",
  offer_sent: "Offer with",
  on_hold: "On hold with",
  accepted: "Joining with",
  offer_rejected: "Resume with",
  did_not_join: "Resume with",
  rejected: "Resume with",
  withdrawn: "Resume with",
};

/** Every candidate has somebody, at every step. */
export const ownerOf = ({ holderIds }: Candidate) => (holderIds.length ? namesOf(holderIds) : "HR");

/** What the owner has them for, like "Resume with" or "Interview with". */
export const heldAs = ({ joinedAt, step }: Candidate) => (joinedAt ? "Resume with" : HELD[step]);

/** "Resume with Prahar Vedya" */
export function Holder({ candidate }: { candidate: Candidate }) {
  return (
    <span>
      {heldAs(candidate)} <b className="font-semibold whitespace-nowrap text-foreground/85">{ownerOf(candidate)}</b>
    </span>
  );
}

/* ---------- what matters at each step ---------- */
export interface Fact {
  label: string;
  width: number;
  /** null when there is nothing to say about this person. */
  value: (candidate: Candidate, me: Me) => string | null;
}

/** From the screening call. Only for those who may see pay. */
const EXPECTS: Fact = {
  label: "Expected pay",
  width: 124,
  value: ({ expectedPay }) => (expectedPay === null ? null : `₹${formatRupees(expectedPay)}`),
};
const NOTICE: Fact = { label: "Notice", width: 92, value: ({ noticeDays }) => (noticeDays === null ? null : plural(noticeDays, "day")) };
const INTERVIEW: Fact = {
  label: "Interview",
  width: 150,
  value: (candidate) => {
    const round = currentRound(candidate);
    return round ? formatMoment(round.startsAt) : null;
  },
};
const LEFT_AT: Fact = {
  label: "Left at",
  width: 170,
  value: ({ leftStep, round }) => leftStep && stepLabel(leftStep, round),
};
const EMAIL = { queued: "On its way", sent: "Sent", failed: "Not delivered" };

const FACTS: Partial<Record<Step, Fact[]>> = {
  screening_pending: [{ label: "Call back", width: 150, value: ({ callbackAt }) => callbackAt && formatMoment(callbackAt) }, NOTICE],
  screened: [
    EXPECTS,
    NOTICE,
    {
      label: "Not approved",
      width: 170,
      value: ({ approval, approvalReason, approverId }) => (approval === "declined" ? (approvalReason ?? nameOf(approverId)) : null),
    },
  ],
  approval_pending: [EXPECTS, NOTICE],
  schedule_pending: [
    {
      label: "Last round",
      width: 150,
      value: ({ rounds }) => {
        const last = rounds.at(-1);
        return last?.feedback ? `Round ${last.number}: ${last.feedback.result}` : null;
      },
    },
    {
      label: "Approved by",
      width: 150,
      value: ({ round, approval, approverId }) => (round === 1 && approval === "approved" ? nameOf(approverId) : null),
    },
  ],
  scheduled: [INTERVIEW],
  conducted: [INTERVIEW],
  feedback_pending: [
    INTERVIEW,
    {
      label: "Request",
      width: 130,
      value: (candidate) => {
        const round = currentRound(candidate);
        return round && isSkipPending(round) ? "Skip feedback" : null;
      },
    },
  ],
  feedback_submitted: [
    {
      label: "Result",
      width: 130,
      value: (candidate) => {
        const round = currentRound(candidate);
        if (!round) return null;
        return round.feedback?.result ?? (isPrivate(round) ? "Confidential" : "Skipped");
      },
    },
    {
      label: "Interviewers",
      width: 170,
      value: (candidate) => {
        const round = currentRound(candidate);
        return round ? namesOf(round.interviewerIds) : null;
      },
    },
    {
      label: "Wants to read it",
      width: 150,
      value: ({ rounds }, me) =>
        can(me, "confidential_feedback.update")
          ? namesOf(rounds.flatMap((r) => r.access.filter((a) => a.status === "pending").map((a) => a.managerId))) || null
          : null,
    },
  ],
  call_pending: [
    EXPECTS,
    NOTICE,
    {
      label: "Did not pick up",
      width: 150,
      value: ({ offerCall, offerCalledAt }) => (offerCall === "no_answer" && offerCalledAt ? formatMoment(offerCalledAt) : null),
    },
  ],
  called: [EXPECTS, NOTICE],
  offer_sent: [EXPECTS, { label: "Offer email", width: 124, value: ({ offerEmail }) => offerEmail && EMAIL[offerEmail] }],
  on_hold: [{ label: "Held after", width: 120, value: ({ round }) => (round ? `Round ${round}` : null) }],
  accepted: [
    {
      label: "Joining",
      width: 130,
      value: ({ joiningOn, joinedAt }) => {
        if (joinedAt) return `Joined ${formatDay(joiningOn ?? dayOf(joinedAt))}`;
        return joiningOn ? formatDay(joiningOn) : "No date yet";
      },
    },
    { label: "Onboarding", width: 130, value: ({ onboarding }) => onboarding && joinerStep(onboarding.status) },
  ],
  rejected: [LEFT_AT],
  withdrawn: [LEFT_AT],
};

/** The facts of a step that are known for at least one of these people. */
export const factsFor = (step: Step, people: Candidate[], me: Me) =>
  (FACTS[step] ?? []).filter((fact) => people.some((candidate) => fact.value(candidate, me)));
