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
      return `Assign a reviewer: ${who}`;
    case "shortlist":
      return one ? `Review ${who}’s resume` : `Review ${count} resumes`;
    case "screening":
      return `Screening call: ${who}`;
    case "callback":
      return `Call back: ${who}`;
    case "screened":
      return `Send for approval: ${who}`;
    case "approval":
      return `Approve for interview: ${who}`;
    case "schedule":
      return `Schedule round ${round}: ${who}`;
    case "interview":
      return `Interview ${who}, round ${round}`;
    case "confirm":
      return `Did round ${round} take place? ${who}`;
    case "feedback":
      return `Give round ${round} feedback: ${who}`;
    case "skip_request":
      return `Answer the request to skip feedback: ${who}`;
    case "decide":
      return `Decide after round ${round}: ${who}`;
    case "offer_call":
      return `Call about the offer: ${who}`;
    case "offer_email":
      return `Send the offer email: ${who}`;
    case "offer_email_failed":
      return `Offer email failed, send it again: ${who}`;
    case "offer_answer":
      return `Get the answer to the offer: ${who}`;
    case "on_hold":
      return `On hold, decide: ${who}`;
    case "joining":
      return `Did they join? ${who}`;
    case "posting":
      return `Post the job on ${plural(count, "more site")}`;
    case "onboarding_start":
      return `Start onboarding: ${who}`;
    case "onboarding_help":
      return `Account needs help: ${who}`;
    case "onboarding_verify":
      return `Verify the onboarding forms: ${who}`;
    case "onboarding_late":
      return `Onboarding forms are late: ${who}`;
    case "onboarding_document":
      return `Check a new document: ${who}`;
    case "onboarding_missing":
      return `Document still missing: ${who}`;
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
