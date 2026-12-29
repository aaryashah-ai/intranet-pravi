import { can, isStaff } from "@/shared/lib/access";
import { formatMoment, formatRupees, plural } from "@/shared/lib/format";
import { nameOf, namesOf } from "@/shared/lib/people";
import { isMyRound, isOver, isSkipPending, needsFeedback, sharedWith } from "@/shared/lib/selectors";
import { roundProgress } from "@/shared/lib/stages";
import type { AppData, Candidate, Me } from "@/shared/lib/types";

/** One line: what the candidate is waiting for. null when there is nothing to say. */
export function noteOf(data: AppData, me: Me, candidate: Candidate): string | null {
  const { stage, reviewerId, myReviewId, callbackAt, expectedPay, noticeDays, rounds } = candidate;
  if (can(me, "feedback.confidential")) {
    const asking = rounds.flatMap((r) => r.access.filter((a) => a.status === "pending").map((a) => a.managerId));
    if (asking.length) return `${namesOf(asking)} asked to read feedback`;
  }
  switch (stage) {
    case "Applied":
      return can(me, "reviews.assign") ? "Needs a reviewer" : null;
    case "In review":
      return myReviewId ? "Waiting for your review" : reviewerId ? `With ${nameOf(reviewerId)}` : null;
    case "Shortlisted":
      return callbackAt ? `Call back ${formatMoment(callbackAt)}` : null;
    case "Screened":
    case "Offer":
      return expectedPay === null
        ? null
        : [`Expects ₹${formatRupees(expectedPay)} a year`, noticeDays === null ? "" : `${plural(noticeDays, "day")} notice`]
            .filter(Boolean)
            .join(" · ");
    case "Interviewing": {
      if (!isStaff(me)) {
        if (rounds.some((r) => isMyRound(r, me) && needsFeedback(r))) return "Waiting for your feedback";
        if (rounds.some((r) => sharedWith(r).includes(me.id))) return "HR shared interview feedback with you";
        return rounds.some((r) => isMyRound(r, me) && r.feedback) ? "Your feedback is in" : null;
      }
      const { last, waiting, next, allDone } = roundProgress(data, candidate);
      if (allDone) return "All rounds done. Ready for a decision";
      if (waiting && last) {
        const who = namesOf(last.interviewerIds);
        if (isSkipPending(last)) return `${who} asked to skip feedback`;
        return isOver(last) ? `Waiting for feedback from ${who}` : `Interview ${formatMoment(last.startsAt)}`;
      }
      return next ? `Ready to schedule round ${next}` : null;
    }
    default:
      return null;
  }
}
