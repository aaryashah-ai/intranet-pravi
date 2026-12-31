import type { AppData, Candidate, Me, PersonId, Round } from "./types";

/* ---------- look-ups ---------- */
export const findCandidate = (data: AppData, id: string) => data.candidates.find((c) => c.id === id)!;
export const findJob = (data: AppData, id: string) => data.jobs.find((j) => j.id === id)!;
export const candidatesForJob = (data: AppData, jobId: string) => data.candidates.filter((c) => c.jobId === jobId);

/* ---------- interviews and feedback ---------- */
export const isOver = (round: Round) => new Date(round.endsAt).getTime() <= Date.now();
export const isMyRound = (round: Round, me: Me) => round.interviewerIds.includes(me.id);
/** The interview has ended, and nobody has said yet whether it took place. */
export const needsConfirmation = (round: Round) => isOver(round) && round.tookPlace === null && !round.feedback;
/** Feedback can be given once the interview took place. */
export const needsFeedback = (round: Round) => !!round.tookPlace && !round.complete;
/** The booking of the interview round someone is at. */
export const currentRound = (candidate: Candidate) => candidate.rounds.find((r) => r.number === candidate.round);
/** Feedback is in, but this person may not read it. */
export const isPrivate = (round: Round) =>
  isOver(round) && round.feedbackNeeded && round.complete && !round.feedback && !["approved", "excused"].includes(round.skip?.status ?? "");
export const isSkipPending = (round: Round) => round.skip?.status === "pending";
export const sharedWith = (round: Round) => round.access.filter((a) => a.status === "granted").map((a) => a.managerId);

/** Managers who may be given confidential feedback: the hiring manager, and whoever an interviewer reports to. */
export function managersOf(data: AppData, candidate: Candidate): PersonId[] {
  const managerOf = new Map(data.people.map((p) => [p.id, p.managerId]));
  const ids = [
    data.jobs.find((j) => j.id === candidate.jobId)?.managerId,
    ...candidate.rounds.flatMap((r) => r.interviewerIds.map((id) => managerOf.get(id))),
  ];
  return [...new Set(ids.filter((id): id is string => !!id))];
}

export interface CandidateRound {
  candidate: Candidate;
  round: Round;
}
const roundsOf = (data: AppData, jobId: string): CandidateRound[] =>
  candidatesForJob(data, jobId).flatMap((candidate) => candidate.rounds.map((round) => ({ candidate, round })));

/** Requests on one job to skip feedback. Only a super admin decides them. */
export const skipRequests = (data: AppData, jobId: string) => roundsOf(data, jobId).filter((x) => isSkipPending(x.round));
/** Requests on one job to read confidential feedback. */
export const accessRequests = (data: AppData, jobId: string) =>
  roundsOf(data, jobId).flatMap((x) =>
    x.round.access.filter((a) => a.status === "pending").map((a) => ({ ...x, who: a.managerId })),
  );
/** Next resume on the same job for this person to review, once this one is decided. */
export const nextReviewId = (data: AppData, { id, jobId }: Candidate) =>
  data.candidates.find((c) => c.myReviewId && c.id !== id && c.jobId === jobId)?.id ?? null;
