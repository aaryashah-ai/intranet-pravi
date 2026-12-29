import { inPanel } from "./candidate-panel";
import { can, isStaff } from "./access";
import { candidatesForJob, isMyRound, isOver, needsFeedback } from "./selectors";
import type { AppData, Candidate, Job, Me } from "./types";

/**
 * The steps a candidate goes through on a job, left to right on the job card.
 * Every job has the same steps.
 */
export interface JobStage {
  /** Used in the URL, e.g. "applied". */
  id: string;
  label: string;
}

/** Everyone who is in any interview round. */
export const ROUNDS = "rounds";
/** Opens the full list of a job instead of one stage. */
export const ALL_STAGES = "all";

export const jobHref = (jobId: string, stageId = ALL_STAGES) => `/recruitment/jobs/${jobId}/${stageId}`;

/** Address of one candidate: their job, at their stage, with their panel open. */
export const candidateHref = (candidate: Candidate) => inPanel(jobHref(candidate.jobId, stageIdOf(candidate)), candidate.id);

const LABELS: Record<string, string> = {
  applied: "Applied",
  review: "Resume review",
  shortlisted: "Shortlisted",
  screened: "Screened",
  rounds: "Interview rounds",
  offer: "Offer",
  hired: "Hired",
  hold: "On hold",
  closed: "Not selected",
};

const STAGE_ID: Record<Candidate["stage"], string> = {
  Applied: "applied",
  "In review": "review",
  Shortlisted: "shortlisted",
  Screened: "screened",
  Interviewing: ROUNDS,
  Offer: "offer",
  Hired: "hired",
  "On hold": "hold",
  Rejected: "closed",
  Withdrawn: "closed",
};

/* ---------- interview rounds ---------- */

/** 1, 2, 3. Someone booked before the number of rounds was lowered keeps their extra round. */
export const roundNumbers = (data: AppData, candidates = data.candidates) => {
  const booked = candidates.flatMap((c) => c.rounds.map((r) => r.number));
  return Array.from({ length: Math.max(data.config.rounds.length, 0, ...booked) }, (_, i) => i + 1);
};

/** Where a candidate is in the interview rounds, and what may happen next. */
export function roundProgress(data: AppData, { rounds }: Candidate) {
  const last = rounds.at(-1);
  const next = (last?.number ?? 0) + 1;
  const total = Math.max(data.config.rounds.length, last?.number ?? 0);
  return {
    last,
    /** The last round still needs its feedback, or a decision that it is not needed. */
    waiting: !!last && !last.complete,
    /** Number of the next round to schedule, or undefined when all are booked. */
    next: next <= data.config.rounds.length ? next : undefined,
    /** An offer waits for every round. */
    allDone: total > 0 && rounds.length === total && rounds.every((r) => r.complete && isOver(r)),
  };
}

/* ---------- stages ---------- */

export const stageIdOf = (candidate: Candidate) => STAGE_ID[candidate.stage];

/** Name of the stage a candidate is at, e.g. "Round 2". */
export function stageLabelOf(candidate: Candidate) {
  if (candidate.stage === "Interviewing") return `Round ${candidate.rounds.at(-1)?.number ?? 1}`;
  const id = stageIdOf(candidate);
  return id === "closed" ? candidate.stage : LABELS[id];
}

/** Still in the running for the job. */
export const isActive = (c: Candidate) => !["Rejected", "Withdrawn", "Hired"].includes(c.stage);

export const candidatesAt = (candidates: Candidate[], stageId: string) => candidates.filter((c) => stageIdOf(c) === stageId);

/* ---------- what is left to do ---------- */

/** Ways to filter a list by where people are. One person can match more than one. */
export const PROGRESS: { value: string; label: string; test: (data: AppData, c: Candidate) => boolean }[] = [
  { value: "review", label: "Left to review", test: (_, c) => c.stage === "Applied" || c.stage === "In review" },
  {
    value: "interview",
    label: "Left to interview",
    test: (data, c) => {
      if (c.stage === "Shortlisted" || c.stage === "Screened") return true;
      if (c.stage !== "Interviewing") return false;
      const { waiting, next } = roundProgress(data, c);
      return !waiting && next !== undefined;
    },
  },
  {
    value: "booked",
    label: "Interview booked",
    test: (_, c) => c.stage === "Interviewing" && c.rounds.some((r) => !isOver(r) && !r.complete),
  },
  { value: "feedback", label: "Feedback due", test: (_, c) => isActive(c) && c.rounds.some(needsFeedback) },
  // rounds are not listed for hired people, who have been through them
  { value: "interviewed", label: "Interviewed", test: (_, c) => c.stage === "Offer" || c.stage === "Hired" || c.rounds.some(isOver) },
  { value: "decide", label: "Ready to decide", test: (data, c) => c.stage === "Interviewing" && roundProgress(data, c).allDone },
];

export interface StageSummary extends JobStage {
  count: number;
  /** What this person has to do here, e.g. "To assign". */
  todo: string | null;
}

/** Stages of a job with the number of candidates this person can see in each. */
export function stageSummaries(data: AppData, me: Me, job: Job): StageSummary[] {
  const candidates = candidatesForJob(data, job.id);
  const summary = (id: string): StageSummary => {
    const here = candidatesAt(candidates, id);
    return { id, label: LABELS[id], count: here.length, todo: todoText(data, me, id, here) };
  };
  const hasPeople = (stage: StageSummary) => stage.count > 0;
  // someone with a few assigned candidates only needs the stages those are at
  if (!isStaff(me)) return Object.keys(LABELS).map(summary).filter(hasPeople);

  return [
    summary("applied"),
    summary("review"),
    summary("shortlisted"),
    // without a screening call nobody stops here
    ...[summary("screened")].filter((s) => data.config.screeningCall || hasPeople(s)),
    summary(ROUNDS),
    summary("offer"),
    summary("hired"),
    // side tracks, shown only when used
    ...[summary("hold"), summary("closed")].filter(hasPeople),
  ];
}

function todoText(data: AppData, me: Me, stageId: string, here: Candidate[]) {
  const staff = isStaff(me);
  const tag = (count: number, text: string) =>
    !count ? null : count === here.length ? text[0].toUpperCase() + text.slice(1) : `${count} ${text}`;

  if (stageId === ROUNDS) {
    const due = here.filter((c) => c.rounds.some((r) => needsFeedback(r) && (staff || isMyRound(r, me)))).length;
    if (due) return tag(due, "feedback due");
    if (!staff) return null;
    return tag(here.filter((c) => roundProgress(data, c).allDone).length, "to decide");
  }
  if (stageId === "review") return tag(here.filter((c) => c.myReviewId).length, "to review");
  if (stageId === "applied") return can(me, "reviews.assign") ? tag(here.length, "to assign") : null;
  if (stageId === "shortlisted" && staff) return tag(here.length, data.config.screeningCall ? "to call" : "waiting");
  if (stageId === "screened" && can(me, "interviews.schedule")) return tag(here.length, "to schedule");
  return null;
}
