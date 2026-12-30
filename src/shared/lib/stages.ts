import { inPanel } from "./candidate-panel";
import { dayOf, formatDate, formatDay, today } from "./format";
import { candidatesForJob } from "./selectors";
import type { AppData, Candidate, Job, Step, Todo } from "./types";

/**
 * The six stages of a job and the steps inside them, in the order a candidate goes through them.
 * This is the only place that names and orders them. What may follow what is decided by the backend.
 */
export interface Stage {
  id: string;
  label: string;
  steps: Step[];
}

export const STAGES: Stage[] = [
  { id: "application", label: "Application", steps: ["applied"] },
  { id: "shortlisting", label: "Shortlisting", steps: ["shortlist_pending", "shortlisted"] },
  { id: "screening", label: "Screening", steps: ["screening_pending", "screened", "approval_pending"] },
  {
    id: "interviews",
    label: "Interviews and feedback",
    steps: ["schedule_pending", "scheduled", "conducted", "feedback_pending", "feedback_submitted"],
  },
  { id: "offer", label: "Offer status", steps: ["call_pending", "called", "offer_sent", "on_hold"] },
  { id: "response", label: "Candidate response", steps: ["accepted", "offer_rejected", "did_not_join"] },
];
/** People who left the six stages. */
export const NOT_SELECTED: Stage = { id: "not-selected", label: "Not selected", steps: ["rejected", "withdrawn"] };
const GROUPS = [...STAGES, NOT_SELECTED];

const LABELS: Record<Step, string> = {
  applied: "Applied",
  shortlist_pending: "In review",
  shortlisted: "Shortlisted",
  screening_pending: "Pending screening",
  screened: "Screened",
  approval_pending: "Pending approval",
  schedule_pending: "Pending scheduling",
  scheduled: "Scheduled",
  conducted: "Held",
  feedback_pending: "Feedback pending",
  feedback_submitted: "Feedback submitted",
  call_pending: "Offer call to make",
  called: "Offer call done",
  offer_sent: "Offer rolled out",
  on_hold: "On hold",
  accepted: "Offer accepted",
  offer_rejected: "Offer rejected",
  did_not_join: "Did not join after acceptance",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};
/** Names from before the steps, still used in older history. */
const OLD_LABELS: Record<string, string> = { in_review: "In review", interviewing: "Interviewing", offer: "Offer", hired: "Hired" };

const isRoundStep = (step: Step) => STAGES[3].steps.includes(step);

/** "Round 2 scheduled", "Pending round 2 scheduling". Without a round it is the plain name. */
export function stepLabel(step: string, round?: number | null) {
  const label = LABELS[step as Step] ?? OLD_LABELS[step] ?? step;
  if (!round || !isRoundStep(step as Step)) return label;
  return step === "schedule_pending" ? `Pending round ${round} scheduling` : `Round ${round} ${label.toLowerCase()}`;
}
/** Everyone who applied is one tab, so this one says what they wait for. */
export const tabLabel = (place: Place) => (place.step === "applied" ? "To assign" : stepLabel(place.step, place.round));

/* ---------- places: a step, and the round when it is an interview ---------- */
export interface Place {
  step: Step;
  round: number | null;
}
/** The first tab under Application: everyone on the job, at any step, who was not turned down. */
export const APPLICANTS = "applicants";

export const placeOf = ({ step, round }: Pick<Candidate, "step" | "round">): Place => ({ step, round: isRoundStep(step) ? round : null });
export const samePlace = (a: Place, b: Place) => a.step === b.step && a.round === b.round;

/** Last part of the address: "screening-pending", or "r2-scheduled". */
const placeId = ({ step, round }: Place) => (round ? `r${round}-` : "") + step.replaceAll("_", "-");
export function placeFrom(id: string): Place | null {
  const [, round, name] = /^(?:r([1-6])-)?([a-z-]+)$/.exec(id) ?? [];
  const step = name?.replaceAll("-", "_") as Step;
  if (!(step in LABELS) || isRoundStep(step) !== !!round) return null;
  return { step, round: round ? Number(round) : null };
}

/** A job. Without a place it opens where there is something to do. */
export const jobHref = (jobId: string, place?: Place | typeof APPLICANTS) =>
  `/recruitment/jobs/${jobId}${place ? `/${place === APPLICANTS ? APPLICANTS : placeId(place)}` : ""}`;
/** Address of one candidate: their job, at their step, with their panel open. */
export const candidateHref = (candidate: Candidate) => inPanel(jobHref(candidate.jobId, placeOf(candidate)), candidate.id);
/** The form for a new employee, filled in with what a candidate who joined told us. */
export const newEmployeeHref = (applicationId: string) => `/people/new?from=${applicationId}`;
export const feedbackHref = (interviewId: string) => `/recruitment/interviews/${interviewId}/feedback`;

/* ---------- who is where. Every number on the screen is the length of one of these lists ---------- */
const TOOK_PLACE: Step[] = ["conducted", "feedback_pending", "feedback_submitted"];
const NOT_SHORTLISTED: Step[] = ["applied", "shortlist_pending", ...NOT_SELECTED.steps];
/** Tabs that also list people who are further on by now, so everyone in them can be at another step. */
export const isLookBack = ({ step }: Place) => step === "conducted" || step === "shortlisted";
/**
 * An interview stays conducted while its feedback is given, so that tab also lists people whose feedback is pending or in.
 * Shortlisted people go straight to screening, so that tab lists everyone who got through shortlisting.
 */
export function candidatesAt(candidates: Candidate[], place: Place) {
  if (place.step === "conducted") return candidates.filter((c) => c.round === place.round && TOOK_PLACE.includes(c.step));
  if (place.step === "shortlisted") return candidates.filter((c) => !NOT_SHORTLISTED.includes(c.step));
  return candidates.filter((c) => samePlace(placeOf(c), place));
}
export const applicantsOf = (candidates: Candidate[]) => candidates.filter((c) => !NOT_SELECTED.steps.includes(c.step));
/** People in one interview round now. */
export const candidatesInRound = (candidates: Candidate[], round: number) =>
  candidates.filter((c) => isRoundStep(c.step) && c.round === round);
export const candidatesIn = (candidates: Candidate[], stage: Stage) => candidates.filter((c) => stage.steps.includes(c.step));
export const stageOf = (step: Step) => GROUPS.find((stage) => stage.steps.includes(step))!;

/** Rounds somebody has reached. The next one appears when the first person moves on to it. */
export const roundsOf = (candidates: Candidate[]) =>
  Array.from({ length: Math.max(1, ...candidates.map((c) => c.round ?? 0)) }, (_, i) => i + 1);

export const placesIn = (stage: Stage, round: number): Place[] =>
  stage.steps.map((step) => ({ step, round: isRoundStep(step) ? round : null }));

/** Still in the running, or on the way to joining. */
export const isActive = (c: Candidate) =>
  !NOT_SELECTED.steps.includes(c.step) && c.step !== "offer_rejected" && c.step !== "did_not_join" && !c.joinedAt;

/* ---------- where to go first ---------- */

/** An interview that is still to come is not work yet, and posting is about the job. */
const isWaiting = (todo: Todo) => todo.kind !== "interview" && !!todo.step;
/** How many people at a place wait for the signed-in person. */
export const todoAt = (todo: Todo[], jobId: string, place: Place) =>
  todo
    .filter((t) => t.jobId === jobId && isWaiting(t) && samePlace(placeOf({ step: t.step!, round: t.round }), place))
    .reduce((sum, t) => sum + t.count, 0);

/** The first place in these stages with work for this person, otherwise with people, otherwise the very first. */
export function firstPlace(data: AppData, jobId: string, stages = STAGES): Place {
  const candidates = candidatesForJob(data, jobId);
  const places = stages.flatMap((stage) =>
    stage.id === "interviews" ? roundsOf(candidates).flatMap((round) => placesIn(stage, round)) : placesIn(stage, 1),
  );
  return (
    places.find((place) => todoAt(data.todo, jobId, place)) ??
    places.find((place) => candidates.some((c) => samePlace(placeOf(c), place))) ??
    places.find((place) => candidatesAt(candidates, place).length) ??
    places[0]
  );
}

/* ---------- versions of a job ---------- */

/** The same job opened again. Newest version first. */
export interface JobFamily {
  id: string;
  versions: Job[];
}
export function jobFamilies(jobs: Job[]): JobFamily[] {
  const families = new Map<string, Job[]>();
  for (const job of jobs) {
    const id = job.versionOf ?? job.id;
    families.set(id, [...(families.get(id) ?? []), job]);
  }
  return [...families].map(([id, versions]) => ({ id, versions: versions.sort((a, b) => b.versionNo - a.versionNo) }));
}
/** "3 Nov to 12 Dec", or "From 3 Dec" while it is not closed. The year is named when it is not this one. */
export function jobDates({ openedAt, closedAt }: Job) {
  if (!openedAt) return "Not opened yet";
  const from = dayOf(openedAt);
  const to = closedAt && dayOf(closedAt);
  const year = today().slice(0, 4);
  const shown = from.startsWith(year) && (!to || to.startsWith(year)) ? formatDay : formatDate;
  return to ? `${shown(from)} to ${shown(to)}` : `From ${shown(from)}`;
}
/** Versions matter only once there is more than one. */
export const versionsOf = (jobs: Job[], job: Job) => jobs.filter((j) => (j.versionOf ?? j.id) === (job.versionOf ?? job.id));
