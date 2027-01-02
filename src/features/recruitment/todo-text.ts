import { inPanel } from "@/shared/lib/candidate-panel";
import { ago, dayOf, formatMoment, plural, timeOf, today } from "@/shared/lib/format";
import { feedbackHref, jobHref, placeOf } from "@/shared/lib/stages";
import type { Todo } from "@/shared/lib/types";

/** What to do, with the name when it is about one person. */
export function todoTitle({ kind, count, candidateName, round }: Todo) {
  const one = count === 1;
  const who = one && candidateName ? candidateName : plural(count, "person", "people");
  switch (kind) {
    case "applied":
      return `Assign Reviewer: ${who}`;
    case "shortlist":
      return one ? `Review ${who}’s Resume` : `Review ${count} Resumes`;
    case "screening":
      return `Screening Call: ${who}`;
    case "callback":
      return `Callback: ${who}`;
    case "screened":
      return `Send for Approval: ${who}`;
    case "approval":
      return `Approve for Interview: ${who}`;
    case "schedule":
      return `Schedule Round ${round}: ${who}`;
    case "interview":
      return `Interview ${who}, Round ${round}`;
    case "confirm":
      return `Confirm Round ${round} Interview: ${who}`;
    case "feedback":
      return `Give Round ${round} Feedback: ${who}`;
    case "skip_request":
      return `Respond to Skip Request: ${who}`;
    case "decide":
      return `Decide After Round ${round}: ${who}`;
    case "offer_call":
      return `Offer Call: ${who}`;
    case "offer_email":
      return `Send Offer Email: ${who}`;
    case "offer_email_failed":
      return `Resend Failed Offer Email: ${who}`;
    case "offer_answer":
      return `Record Offer Response: ${who}`;
    case "on_hold":
      return `Decide on Hold: ${who}`;
    case "joining":
      return `Confirm Joining: ${who}`;
    case "posting":
      return `Post Job on ${plural(count, "More Site")}`;
    case "onboarding_start":
      return `Start Onboarding: ${who}`;
    case "onboarding_help":
      return `Account Needs Attention: ${who}`;
    case "onboarding_verify":
      return `Verify Onboarding Forms: ${who}`;
    case "onboarding_late":
      return `Overdue Onboarding Forms: ${who}`;
    case "onboarding_document":
      return `Check New Document: ${who}`;
    case "onboarding_missing":
      return `Missing Document: ${who}`;
  }
}

export function todoTime({ kind, since }: Todo) {
  if (kind !== "interview") return ago(since);
  return dayOf(since) === today() ? `Today at ${timeOf(since)}` : formatMoment(since);
}

/** Straight to the work: the form, the one candidate, or the list of people waiting. */
export function todoHref({ kind, jobId, onboardingId, step, round, count, candidateId, interviewId }: Todo) {
  if (!jobId) return count === 1 && onboardingId ? `/people/joiners/${onboardingId}` : "/people/joiners";
  if ((kind === "feedback" || kind === "confirm") && interviewId) return feedbackHref(interviewId);
  if (!step) return jobHref(jobId);
  const list = jobHref(jobId, placeOf({ step, round }));
  return count === 1 && candidateId ? inPanel(list, candidateId) : list;
}
