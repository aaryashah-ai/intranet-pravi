/** Jobs, candidates, interviews and feedback. */
import { can, isSuperAdmin, usesRecruitment } from "../lib/access";
import type {
  Access,
  Candidate,
  Channel,
  Config,
  Feedback,
  Job,
  JobStatus,
  Me,
  MeetingProvider,
  Platform,
  Question,
  QuestionType,
  Round,
  Skip,
  Stage,
} from "../lib/types";
import { api, ApiError, eachOf, everyPage, newRequestId, orElse, query } from "./client";

const BASE = "/api/v1/recruitment";

/* ---------- what the backend sends ---------- */
interface JobOut {
  id: string;
  title: string;
  department_id: string;
  department_name: string;
  hiring_manager_id: string | null;
  location: string;
  description: string;
  status: JobStatus;
}
interface ChannelOut {
  platform: Platform;
  status: Channel["status"];
  application_path: string;
}
export interface ResumeFile {
  id: string;
  file_name: string;
  mime_type: string;
  uploaded_at: string;
}
interface ApplicationOut {
  id: string;
  job_id: string;
  job_title: string;
  department_id: string;
  department_name: string;
  channel: string;
  stage: keyof typeof STAGES;
  applied_at: string;
  full_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  experience_years: string | null;
  notice_period_days: number | null;
  class_10: string | null;
  class_12: string | null;
  degree: string | null;
  masters: string | null;
  resumes?: ResumeFile[];
}
interface QuestionOut {
  id: string;
  label: string;
  kind: QuestionType;
}
interface InterviewOut {
  id: string;
  round: number;
  status: "scheduled" | "cancelled";
  starts_at: string;
  ends_at: string;
  provider: MeetingProvider;
  meeting_link: string | null;
  form_snapshot: QuestionOut[];
  revision: number;
  integration_status: Round["invite"];
  panel_ids: string[];
  feedback_complete: boolean;
}
interface FeedbackOut {
  answers: { question_id: string; value: boolean | number | string }[];
  questions: QuestionOut[];
  additional_answers: { question: QuestionOut; answer: boolean | number | string | null }[];
  note: string | null;
  result: "cleared" | "rejected";
  confidential: boolean;
}
export interface CallOut {
  id: string;
  application_id: string;
  called_by: string;
  called_at: string;
  outcome: "connected" | "no_answer" | "call_back" | "not_interested";
  callback_at: string | null;
  current_pay: number | null;
  expected_pay: number | null;
  notice_period_days: number | null;
  can_join_from: string | null;
  willing_to_relocate: boolean | null;
  work_mode: string | null;
  other_offers: string | null;
  reason_for_moving: string | null;
  recommendation: string | null;
  notes: string | null;
}

/* ---------- names on the screen ---------- */
const STAGES = {
  applied: "Applied",
  in_review: "In review",
  shortlisted: "Shortlisted",
  screened: "Screened",
  interviewing: "Interviewing",
  offer: "Offer",
  hired: "Hired",
  rejected: "Rejected",
  on_hold: "On hold",
  withdrawn: "Withdrawn",
} as const satisfies Record<string, Stage>;
export const stageName = (stage: string): string => STAGES[stage as keyof typeof STAGES] ?? stage;

export const PLATFORM_NAMES: Record<Platform, string> = {
  career_page: "Career page",
  linkedin: "LinkedIn",
  indeed: "Indeed",
};
const SOURCE_NAMES: Record<string, string> = {
  ...PLATFORM_NAMES,
  referral: "Referral",
  email: "Email",
  import: "Imported",
};
/** Choices in the candidate list's Platform filter. */
export const CANDIDATE_SOURCES = Object.values(SOURCE_NAMES);

export const MEETING_NAMES: Record<MeetingProvider, string> = {
  google_meet: "Google Meet",
  zoom: "Zoom",
  in_person: "In person",
};

/* ---------- from backend to screen ---------- */
const toQuestion = ({ id, label, kind }: QuestionOut): Question => ({ id, label, type: kind });
const fromQuestion = ({ id, label, type }: Question): QuestionOut => ({ id, label: label.trim(), kind: type });

const toJob = (job: JobOut, channels: Channel[]): Job => ({
  id: job.id,
  title: job.title,
  department: job.department_name,
  departmentId: job.department_id,
  managerId: job.hiring_manager_id,
  location: job.location,
  description: job.description,
  status: job.status,
  channels,
});

const toCandidate = (a: ApplicationOut): Candidate => ({
  id: a.id,
  name: a.full_name,
  email: a.email,
  phone: a.phone,
  jobId: a.job_id,
  jobTitle: a.job_title,
  source: SOURCE_NAMES[a.channel] ?? a.channel,
  stage: STAGES[a.stage],
  appliedAt: a.applied_at,
  experience: a.experience_years === null ? null : Number(a.experience_years),
  city: a.city,
  noticeDays: a.notice_period_days,
  degree: a.degree,
  masters: a.masters,
  class10: a.class_10,
  class12: a.class_12,
  reviewerId: null,
  myReviewId: null,
  callbackAt: null,
  expectedPay: null,
  rounds: [],
});

function toFeedback(f: FeedbackOut): Feedback {
  const shown = (value: boolean | number | string | null) =>
    value === true ? "Yes" : value === false ? "No" : value === null ? "" : String(value);
  const valueOf = new Map(f.answers.map((a) => [a.question_id, a.value]));
  const ratings = f.questions.filter((q) => q.kind === "rating").map((q) => Number(valueOf.get(q.id)));
  return {
    result: f.result === "cleared" ? "Cleared" : "Rejected",
    note: f.note ?? "",
    average: ratings.length ? Math.round((ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10) / 10 : null,
    answers: [
      ...f.questions.map((q) => ({
        label: q.label,
        value: shown(valueOf.get(q.id) ?? null),
        written: q.kind === "written",
      })),
      ...f.additional_answers.map((a) => ({
        label: a.question.label,
        value: shown(a.answer),
        written: a.question.kind === "written",
      })),
    ],
    confidential: f.confidential,
  };
}

/* ---------- interviews of one candidate ---------- */
const STAGES_WITH_ROUNDS: Stage[] = ["Interviewing", "Offer", "On hold"];

async function toRound(me: Me, i: InterviewOut): Promise<Round> {
  const path = `${BASE}/interviews/${i.id}`;
  const isOver = new Date(i.ends_at).getTime() <= Date.now();
  const isMine = i.panel_ids.includes(me.id);
  const feedback = isOver && i.feedback_complete ? await orElse(api.get<FeedbackOut>(`${path}/feedback/`), null) : null;
  const [skips, access] = await Promise.all([
    !feedback && (isMine || can(me, "interviews.schedule")) ? orElse(api.get<Skip[]>(`${path}/skips/`), []) : [],
    feedback?.confidential && can(me, "feedback.confidential")
      ? orElse(api.get<{ manager_id: string; status: Access["status"] }[]>(`${path}/feedback/access/`), [])
      : [],
  ]);
  return {
    id: i.id,
    number: i.round,
    interviewerIds: i.panel_ids,
    startsAt: i.starts_at,
    endsAt: i.ends_at,
    provider: i.provider,
    link: i.meeting_link,
    revision: i.revision,
    invite: i.integration_status,
    questions: i.form_snapshot.map(toQuestion),
    complete: i.feedback_complete,
    feedback: feedback && toFeedback(feedback),
    skip: skips.at(-1) ?? null,
    access: access.map((a) => ({ managerId: a.manager_id, status: a.status })),
  };
}

export async function loadRounds(me: Me, applicationId: string): Promise<Round[]> {
  if (!can(me, "interviews.schedule") && !can(me, "interviews.take")) return [];
  const interviews = await orElse(api.get<InterviewOut[]>(`${BASE}/applications/${applicationId}/interviews/`), []);
  const booked = interviews.filter((i) => i.status === "scheduled").sort((a, b) => a.round - b.round);
  return Promise.all(booked.map((i) => toRound(me, i)));
}

/* ---------- loading ---------- */
const latestCall = async (id: string) =>
  (await api.get<{ items: CallOut[] }>(`${BASE}/applications/${id}/calls/?limit=1`)).items[0] as CallOut | undefined;

/** Adds what the list of applications does not say: rounds, reviewer, pay and calls to make. */
async function complete(me: Me, candidates: Candidate[]) {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const inReview = candidates.filter((c) => c.stage === "In review");
  const jobIds = [...new Set(inReview.map((c) => c.jobId))];
  await Promise.all([
    eachOf(candidates.filter((c) => STAGES_WITH_ROUNDS.includes(c.stage)), async (c) => {
      c.rounds = await loadRounds(me, c.id);
    }),
    can(me, "reviews.assign")
      ? eachOf(jobIds, async (jobId) => {
          const pool = await api.get<{ id: string; reviewer_id: string | null }[]>(`${BASE}/reviews/pool/${query({ job_id: jobId })}`);
          for (const { id, reviewer_id } of pool) {
            const candidate = byId.get(id);
            if (candidate) candidate.reviewerId = reviewer_id;
          }
        })
      : null,
    can(me, "reviews.do") && inReview.length
      ? everyPage<{ id: string; application_id: string }>(`${BASE}/reviews/mine/`, { status: "pending" }).then((reviews) => {
          for (const review of reviews) {
            const candidate = byId.get(review.application_id);
            if (candidate) Object.assign(candidate, { myReviewId: review.id, reviewerId: me.id });
          }
        })
      : null,
    can(me, "pay.view")
      ? eachOf(candidates.filter((c) => c.stage === "Screened" || c.stage === "Offer"), async (c) => {
          const call = await latestCall(c.id);
          c.expectedPay = call?.expected_pay ?? null;
          // what they said on the phone is newer than what they wrote when they applied
          c.noticeDays = call?.notice_period_days ?? c.noticeDays;
        })
      : null,
    can(me, "pay.view") && candidates.some((c) => c.stage === "Shortlisted")
      ? everyPage<CallOut>(`${BASE}/screening-callbacks/`, { through: "2100-01-01T00:00:00Z" }).then((calls) => {
          for (const call of calls) {
            const candidate = byId.get(call.application_id);
            if (candidate) candidate.callbackAt = call.callback_at;
          }
        })
      : null,
  ]);
  return candidates;
}

async function loadJobs(me: Me, applications: ApplicationOut[]): Promise<Job[]> {
  if (can(me, "jobs.manage")) {
    const jobs = await everyPage<JobOut>(`${BASE}/jobs/`);
    return eachOf(jobs, async (job) => toJob(job, await loadChannels(job.id)));
  }
  // reviewers and interviewers may not list jobs, but their candidates say which jobs they are for
  const seen = new Map<string, Job>();
  for (const a of applications) {
    if (!seen.has(a.job_id)) {
      const known = { id: a.job_id, title: a.job_title, department_id: a.department_id, department_name: a.department_name };
      seen.set(a.job_id, toJob({ ...known, hiring_manager_id: null, location: "", description: "", status: "open" }, []));
    }
  }
  return [...seen.values()];
}

const loadChannels = async (jobId: string): Promise<Channel[]> => {
  const order: Platform[] = ["career_page", "linkedin", "indeed"];
  const channels = await api.get<ChannelOut[]>(`${BASE}/jobs/${jobId}/channels/`);
  return channels
    .map((c) => ({ platform: c.platform, status: c.status, applicationPath: c.application_path }))
    .sort((a, b) => order.indexOf(a.platform) - order.indexOf(b.platform));
};

export async function loadHiring(me: Me): Promise<{ jobs: Job[]; candidates: Candidate[] }> {
  if (!usesRecruitment(me)) return { jobs: [], candidates: [] };
  const applications = await orElse(everyPage<ApplicationOut>(`${BASE}/applications/`), []);
  const [jobs, candidates] = await Promise.all([loadJobs(me, applications), complete(me, applications.map(toCandidate))]);
  return { jobs, candidates };
}

/** One candidate again after a change, or null when this person can no longer see them. */
export async function loadCandidate(me: Me, id: string): Promise<Candidate | null> {
  const application = await orElse(api.get<ApplicationOut>(`${BASE}/applications/${id}/`), null);
  return application && (await complete(me, [toCandidate(application)]))[0];
}

export const DEFAULT_CONFIG: Config = {
  screeningCall: true,
  reviewHours: 24,
  mainReviewerId: null,
  helperReviewerId: null,
  rounds: [],
  reminderTime: "09:00",
};

interface ReviewSettingsOut {
  main_reviewer_id: string | null;
  helper_reviewer_id: string | null;
  review_hours: number;
  screening_call: boolean;
}
interface InterviewSettingsOut {
  rounds: { name: string; questions: QuestionOut[] }[];
  reminder_time: string;
}

export async function loadConfig(me: Me): Promise<Config> {
  const mayReadRounds = isSuperAdmin(me) || (["interviews.schedule", "forms.edit", "interviews.take"] as const).some((p) => can(me, p));
  const [reviews, interviews] = await Promise.all([
    isSuperAdmin(me) || can(me, "reviews.assign") ? api.get<ReviewSettingsOut>(`${BASE}/settings/recruitment/`) : null,
    mayReadRounds ? api.get<InterviewSettingsOut>(`${BASE}/settings/interviews/`) : null,
  ]);
  return {
    ...DEFAULT_CONFIG,
    ...(reviews && {
      screeningCall: reviews.screening_call,
      reviewHours: reviews.review_hours,
      mainReviewerId: reviews.main_reviewer_id,
      helperReviewerId: reviews.helper_reviewer_id,
    }),
    ...(interviews && {
      rounds: interviews.rounds.map((r) => ({ name: r.name, questions: r.questions.map(toQuestion) })),
      reminderTime: interviews.reminder_time.slice(0, 5),
    }),
  };
}

/* ---------- settings ---------- */
export const saveReviewSettings = (config: Config) =>
  api.patch(`${BASE}/settings/recruitment/`, {
    main_reviewer_id: config.mainReviewerId,
    helper_reviewer_id: config.helperReviewerId,
    review_hours: config.reviewHours,
    screening_call: config.screeningCall,
  });

/** Replaces every round, so send them all. */
export const saveInterviewSettings = ({ rounds, reminderTime }: Pick<Config, "rounds" | "reminderTime">) =>
  api.put(`${BASE}/settings/interviews/`, {
    rounds: rounds.map((r) => ({ name: r.name, questions: r.questions.map(fromQuestion) })),
    reminder_time: reminderTime,
  });

export const saveQuestions = (round: number, questions: Question[]) =>
  api.put(`${BASE}/interview-rounds/${round}/questions/`, { questions: questions.map(fromQuestion) });

/* ---------- jobs ---------- */
export interface JobDraft {
  title: string;
  departmentId: string;
  managerId: string | null;
  location: string;
  description: string;
  status: JobStatus;
}
const fromJobDraft = (d: JobDraft) => ({
  title: d.title.trim(),
  department_id: d.departmentId,
  hiring_manager_id: d.managerId,
  location: d.location.trim(),
  description: d.description.trim(),
  status: d.status,
});

/** Last part of the job's public address, unique even for two jobs with the same title. */
const slugOf = (title: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "job"}-${newRequestId().slice(0, 6)}`;

/** Opens a job. It goes live on the career page, and the other platforms wait to be posted by hand. */
export async function createJob(draft: JobDraft, platforms: Platform[]) {
  const job = await api.post<JobOut>(`${BASE}/jobs/`, { ...fromJobDraft(draft), slug: slugOf(draft.title) });
  await setChannel(job.id, "career_page", "live");
  for (const platform of ["linkedin", "indeed"] as const) {
    if (!platforms.includes(platform)) await setChannel(job.id, platform, "closed");
  }
}
export const updateJob = (id: string, draft: JobDraft) => api.patch(`${BASE}/jobs/${id}/`, fromJobDraft(draft));
export const setChannel = (jobId: string, platform: Platform, status: Channel["status"]) =>
  api.patch(`${BASE}/jobs/${jobId}/channels/${platform}/`, { status });

/* ---------- reviews ---------- */
/** Gives chosen resumes to reviewers. Someone who already had one of them no longer has to review it. */
export const assignReviews = (requestId: string, shares: { reviewer_id: string; application_ids: string[] }[]) =>
  api.post(`${BASE}/reviews/assign-selected/`, { request_id: requestId, shares });
export const decideReview = (reviewId: string, decision: "shortlist" | "not_shortlist" | "other_role", jobId?: string) =>
  api.post(`${BASE}/reviews/${reviewId}/decision/`, { request_id: newRequestId(), decision, suggested_job_id: jobId });
export const loadOpenJobs = () => everyPage<{ id: string; title: string; location: string }>(`${BASE}/review-jobs/`);

/* ---------- stages ---------- */
/** Before the interviews. After they start, use decideHiring. */
export const setStage = (id: string, stage: "applied" | "on_hold" | "rejected" | "withdrawn", reason: string) =>
  api.post(`${BASE}/applications/${id}/stage/`, { request_id: newRequestId(), stage, reason });
export const decideHiring = (
  id: string,
  stage: "interviewing" | "offer" | "hired" | "on_hold" | "rejected" | "withdrawn",
  reason: string,
) => api.post(`${BASE}/applications/${id}/hiring-decision/`, { request_id: newRequestId(), stage, reason });

/* ---------- calls ---------- */
export type CallDraft = Partial<Omit<CallOut, "id" | "application_id" | "called_by" | "called_at">> &
  Pick<CallOut, "outcome"> & { city?: string | null; experience_years?: number | null };
export const logCall = (requestId: string, id: string, call: CallDraft) =>
  api.post(`${BASE}/applications/${id}/calls/`, { ...call, request_id: requestId });

/* ---------- interviews ---------- */
export interface Slot {
  starts_at: string;
  ends_at: string;
}
export const scheduleInterview = (requestId: string, id: string, round: number, panel: string[], slot: Slot) =>
  api.post(`${BASE}/applications/${id}/interviews/`, { request_id: requestId, round, panel_ids: panel, ...slot });
export const moveInterview = (requestId: string, round: Round, panel: string[], slot: Slot, reason: string) =>
  api.post(`${BASE}/interviews/${round.id}/reschedule/`, {
    request_id: requestId,
    expected_revision: round.revision,
    reason,
    panel_ids: panel,
    ...slot,
  });
export const cancelInterview = (requestId: string, round: Round, reason: string) =>
  api.post(`${BASE}/interviews/${round.id}/cancel/`, { request_id: requestId, expected_revision: round.revision, reason });
export const retryInvite = (round: Round) => api.post(`${BASE}/interviews/${round.id}/retry-sync/`);
export const applicationOfInterview = async (id: string) =>
  (await api.get<{ application_id: string }>(`${BASE}/interviews/${id}/`)).application_id;

/* ---------- feedback ---------- */
export interface FeedbackDraft {
  answers: { question_id: string; value: boolean | number | string }[];
  note: string;
  result: "cleared" | "rejected";
  confidential: boolean;
}
export const sendFeedback = (requestId: string, round: Round, feedback: FeedbackDraft) =>
  api.post(`${BASE}/interviews/${round.id}/feedback/`, { ...feedback, request_id: requestId });
export const setConfidential = (round: Round, confidential: boolean) =>
  api.patch(`${BASE}/interviews/${round.id}/feedback/confidential/`, { confidential });
export const askToSkip = (requestId: string, round: Round, reason: string) =>
  api.post(`${BASE}/interviews/${round.id}/skips/`, { request_id: requestId, reason });
export const excuseFeedback = (requestId: string, round: Round, reason: string) =>
  api.post(`${BASE}/interviews/${round.id}/excuse/`, { request_id: requestId, reason });
export const decideSkip = (skipId: string, approve: boolean, reason: string) =>
  api.post(`${BASE}/feedback-skips/${skipId}/decision/`, { request_id: newRequestId(), approve, reason });
export const askForAccess = (round: Round) => api.post(`${BASE}/interviews/${round.id}/feedback/access-request/`);
export const setAccess = (round: Round, managerId: string, status: "granted" | "declined" | "withdrawn") =>
  api.put(`${BASE}/interviews/${round.id}/feedback/access/`, { manager_id: managerId, status });

/* ---------- one candidate's file ---------- */
export interface HistoryItem {
  title: string;
  note: string | null;
  by: string | null;
  at: string;
}
export interface CandidateFile {
  resumes: ResumeFile[];
  history: HistoryItem[];
  calls: CallOut[];
  rounds: Round[];
  emails: { id: string; kind?: EmailKind; subject: string; status: string; created_at: string }[];
}
interface HistoryOut {
  stages: { from_stage: string | null; to_stage: string; changed_by: string | null; reason: string | null; changed_at: string }[];
  job_moves: { from_job_id: string; to_job_id: string; moved_by: string; moved_at: string }[];
}

export async function loadFile(me: Me, candidate: Candidate): Promise<CandidateFile> {
  const path = `${BASE}/applications/${candidate.id}`;
  const [application, history, calls, rounds, emails] = await Promise.all([
    api.get<ApplicationOut>(`${path}/`),
    api.get<HistoryOut>(`${path}/history/`),
    can(me, "pay.view") ? orElse(everyPage<CallOut>(`${path}/calls/`), []) : [],
    candidate.rounds.length ? candidate.rounds : loadRounds(me, candidate.id),
    can(me, "candidates.manage") && (candidate.stage === "Rejected" || candidate.stage === "On hold")
      ? everyPage<CandidateFile["emails"][number]>(`${path}/emails/`)
      : [],
  ]);
  return {
    resumes: application.resumes ?? [],
    calls,
    rounds,
    emails,
    history: [
      ...history.stages.map((s) => ({ title: stageName(s.to_stage), note: s.reason, by: s.changed_by, at: s.changed_at })),
      ...history.job_moves.map((m) => ({ title: "Moved to another job", note: null, by: m.moved_by, at: m.moved_at })),
    ].sort((a, b) => a.at.localeCompare(b.at)),
  };
}
export const resumeUrl = (file: ResumeFile, download = false) => `${BASE}/resumes/${file.id}/content/${download ? "?download=true" : ""}`;

/* ---------- email templates ---------- */
/** What an email tells the candidate. */
export type EmailKind = "rejection" | "on_hold";
export const templateKind = ({ key }: Pick<Template, "key">): EmailKind =>
  key.startsWith("candidate_on_hold") ? "on_hold" : "rejection";
export interface Template {
  id: string;
  key: string;
  name: string;
  subject: string;
  body: string;
  is_active: boolean;
}
export const loadTemplates = () => api.get<Template[]>(`${BASE}/email-templates/`);
export const createTemplate = (kind: EmailKind, t: Pick<Template, "name" | "subject" | "body">) =>
  api.post(`${BASE}/email-templates/`, { ...t, key: `candidate_${kind}_${newRequestId().slice(0, 8)}` });
export const updateTemplate = (id: string, t: Partial<Pick<Template, "name" | "subject" | "body" | "is_active">>) =>
  api.patch(`${BASE}/email-templates/${id}/`, t);
const EMAIL_PATHS: Record<EmailKind, string> = { rejection: "rejection-email", on_hold: "on-hold-email" };
export const sendCandidateEmail = (kind: EmailKind, requestId: string, id: string, templateId: string) =>
  api.post(`${BASE}/applications/${id}/${EMAIL_PATHS[kind]}/`, { request_id: requestId, template_id: templateId });

/* ---------- imports ---------- */
export interface ImportResult {
  dry_run: boolean;
  imported: number;
  rows: { row: number; status: "ready" | "imported" | "duplicate" | "invalid"; email: string | null; error: string | null }[];
}
export function importCandidates(requestId: string, jobId: string, file: File, dryRun: boolean) {
  const form = new FormData();
  form.set("job_id", jobId);
  form.set("request_id", requestId);
  form.set("dry_run", String(dryRun));
  form.set("file", file);
  return api.post<ImportResult>(`${BASE}/imports/`, form);
}

/** A page or list that this person may not open. */
export const isMissing = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 403);
