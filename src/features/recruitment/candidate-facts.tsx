import { joinerStep } from "@/features/onboarding/status";
import { can } from "@/shared/lib/access";
import { dayOf, formatDay, formatMoment, formatRupees, plural } from "@/shared/lib/format";
import { nameOf, namesOf } from "@/shared/lib/people";
import { currentRound, isPrivate, isSkipPending } from "@/shared/lib/selectors";
import { stepLabel } from "@/shared/lib/stages";
import type { Candidate, Me, Step } from "@/shared/lib/types";

/* ---------- who has the candidate now ---------- */
const HELD: Record<Step, string> = {
  applied: "Managed By",
  shortlist_pending: "Under Review By",
  shortlisted: "Managed By",
  screening_pending: "Screening Call By",
  screened: "Managed By",
  approval_pending: "Awaiting Approval From",
  schedule_pending: "Scheduling By",
  scheduled: "Interview With",
  conducted: "Awaiting Confirmation From",
  feedback_pending: "Awaiting Feedback From",
  feedback_submitted: "Awaiting Decision From",
  call_pending: "Offer Call By",
  called: "Offer Email By",
  offer_sent: "Offer Managed By",
  on_hold: "On Hold With",
  accepted: "Joining Managed By",
  offer_rejected: "Managed By",
  did_not_join: "Managed By",
  rejected: "Managed By",
  withdrawn: "Managed By",
};

/** Every candidate has somebody, at every step. */
export const ownerOf = ({ holderIds }: Candidate) => (holderIds.length ? namesOf(holderIds) : "HR");

/** What the owner has them for, like "Managed By" or "Interview With". */
export const heldAs = ({ joinedAt, step }: Candidate) => (joinedAt ? "Managed By" : HELD[step]);

/** "Managed By Prahar Vedya" */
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
  label: "Expected Pay",
  width: 124,
  value: ({ expectedPay }) => (expectedPay === null ? null : `₹${formatRupees(expectedPay)}`),
};
const NOTICE: Fact = { label: "Notice Period", width: 92, value: ({ noticeDays }) => (noticeDays === null ? null : plural(noticeDays, "day")) };
const INTERVIEW: Fact = {
  label: "Interview",
  width: 150,
  value: (candidate) => {
    const round = currentRound(candidate);
    return round ? formatMoment(round.startsAt) : null;
  },
};
const LEFT_AT: Fact = {
  label: "Last Stage",
  width: 170,
  value: ({ leftStep, round }) => leftStep && stepLabel(leftStep, round),
};
const EMAIL = { queued: "Sending", sent: "Sent", failed: "Not Delivered" };

const FACTS: Partial<Record<Step, Fact[]>> = {
  screening_pending: [{ label: "Callback", width: 150, value: ({ callbackAt }) => callbackAt && formatMoment(callbackAt) }, NOTICE],
  screened: [
    EXPECTS,
    NOTICE,
    {
      label: "Approval Declined",
      width: 170,
      value: ({ approval, approvalReason, approverId }) => (approval === "declined" ? (approvalReason ?? nameOf(approverId)) : null),
    },
  ],
  approval_pending: [EXPECTS, NOTICE],
  schedule_pending: [
    {
      label: "Last Round",
      width: 150,
      value: ({ rounds }) => {
        const last = rounds.at(-1);
        return last?.feedback ? `Round ${last.number}: ${last.feedback.result}` : null;
      },
    },
    {
      label: "Approved By",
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
        return round && isSkipPending(round) ? "Skip Feedback" : null;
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
      label: "Access Requested By",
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
      label: "Unanswered Calls",
      width: 150,
      value: ({ offerCall, offerCalledAt }) => (offerCall === "no_answer" && offerCalledAt ? formatMoment(offerCalledAt) : null),
    },
  ],
  called: [EXPECTS, NOTICE],
  offer_sent: [EXPECTS, { label: "Offer Email", width: 124, value: ({ offerEmail }) => offerEmail && EMAIL[offerEmail] }],
  on_hold: [{ label: "On Hold After", width: 120, value: ({ round }) => (round ? `Round ${round}` : null) }],
  accepted: [
    {
      label: "Joining",
      width: 130,
      value: ({ joiningOn, joinedAt }) => {
        if (joinedAt) return `Joined ${formatDay(joiningOn ?? dayOf(joinedAt))}`;
        return joiningOn ? formatDay(joiningOn) : "Not Set";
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
