/** Jobs, candidates, interviews and feedback. */
import type { JoinerStatus } from "./onboarding";
import { can, isStaff, isSuperAdmin, usesRecruitment } from "../lib/access";
import { placeOf, stepLabel } from "../lib/stages";
import type {
  Access,
  Candidate,
  Channel,
  Config,
  FeedbackHours,
  Feedback,
  Job,
  JobStatus,
  InterviewEmail,
  JobRoundForm,
  Me,
  MeetingProvider,
  PersonId,
  Platform,
  Question,
  QuestionType,
  Round,
  Skip,
  Step,
  Todo,
  TodoKind,
} from "../lib/types";
import { api, ApiError, everyPage, newRequestId, orElse } from "./client";

const BASE = "/api/v1/recruitment";

/* ---------- what the backend sends ---------- */
interface JobOut {
  id: string;
  title: string;
  department_id: string;
  department_name: string;
  hiring_manager_id: string | null;
  hr_owner_id: string | null;
  version_of: string | null;
  version_no: number;
  location: string;
  description: string;
  status: JobStatus;
  opened_at: string | null;
  closed_at: string | null;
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
  referred_by: string | null;
  job_status: JobStatus;
  job_location: string;
  job_opened_at: string | null;
  job_closed_at: string | null;
  version_of: string | null;
  version_no: number;
  hr_owner_id: string | null;
  hiring_manager_id: string | null;
  step: Step;
  step_since: string;
  round: number | null;
  left_step: Step | null;
  holder_ids: string[];
  reviewer_id: string | null;
  approver_id: string | null;
  approval: Candidate["approval"];
  approval_reason: string | null;
  offer_call: Candidate["offerCall"];
  offer_called_at: string | null;
  offer_email: Candidate["offerEmail"];
  joining_on: string | null;
  joined_at: string | null;
  has_employee: boolean;
  onboarding_id: string | null;
  onboarding_status: JoinerStatus | null;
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
  skills: string[];
  resumes?: ResumeFile[];
}
interface TodoOut {
  kind: TodoKind;
  job_id: string | null;
  onboarding_id: string | null;
  job_title: string;
  version_no: number;
  versions: number;
  step: Step | null;
  round: number | null;
  count: number;
  since: string;
  application_id: string | null;
  candidate_name: string | null;
  interview_id: string | null;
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
  took_place: boolean | null;
  feedback_complete: boolean;
  feedback_required: boolean;
  emails: InterviewEmail[];
}
/** One round as lists show it. */
interface ListedRoundOut extends Omit<InterviewOut, "status" | "emails"> {
  application_id: string;
  /** Both are null for feedback this person may not read. */
  result: FeedbackOut["result"] | null;
  confidential: boolean | null;
  skip: Skip | null;
  access: AccessOut[];
}
interface AccessOut {
  manager_id: string;
  status: Access["status"];
}
interface FeedbackOut {
  answers: { question_id: string; value: boolean | number | string }[];
  questions: QuestionOut[];
  additional_answers: { question: QuestionOut; answer: boolean | number | string | null }[];
  note: string | null;
  result: "cleared" | "rejected" | "clarified";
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
  /** The variable part of current_pay. null when the split was not noted. */
  current_pay_variable: number | null;
  expected_pay: number | null;
  expected_pay_variable: number | null;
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
export const PLATFORM_NAMES: Record<Platform, string> = {
  career_page: "Career Page",
  linkedin: "LinkedIn",
  indeed: "Indeed",
};
const SOURCE_NAMES: Record<string, string> = {
  ...PLATFORM_NAMES,
  referral: "Referral",
  email: "Email",
  import: "Imported",
};

export const MEETING_NAMES: Record<MeetingProvider, string> = {
  google_meet: "Google Meet",
  zoom: "Zoom",
  in_person: "In Person",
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
  hrOwnerId: job.hr_owner_id,
  versionOf: job.version_of,
  versionNo: job.version_no,
  location: job.location,
  description: job.description,
  status: job.status,
  openedAt: job.opened_at,
  closedAt: job.closed_at,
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
  referredBy: a.referred_by,
  step: a.step,
  stepSince: a.step_since,
  round: a.round,
  leftStep: a.left_step,
  appliedAt: a.applied_at,
  experience: a.experience_years === null ? null : Number(a.experience_years),
  city: a.city,
  noticeDays: a.notice_period_days,
  degree: a.degree,
  masters: a.masters,
  skills: a.skills,
  class10: a.class_10,
  class12: a.class_12,
  holderIds: a.holder_ids,
  reviewerId: a.reviewer_id,
  approverId: a.approver_id,
  approval: a.approval,
  approvalReason: a.approval_reason,
  myReviewId: null,
  callbackAt: null,
  offerCall: a.offer_call,
  offerCalledAt: a.offer_called_at,
  offerEmail: a.offer_email,
  joiningOn: a.joining_on,
  joinedAt: a.joined_at,
  hasEmployee: a.has_employee,
  onboarding: a.onboarding_id && a.onboarding_status ? { id: a.onboarding_id, status: a.onboarding_status } : null,
  expectedPay: null,
  rounds: [],
});

const VERDICT_NAMES = { cleared: "Cleared", rejected: "Rejected", clarified: "Clarified, Yes" } as const;
function toFeedback(f: FeedbackOut): Feedback {
  const shown = (value: boolean | number | string | null) =>
    value === true ? "Yes" : value === false ? "No" : value === null ? "" : String(value);
  const valueOf = new Map(f.answers.map((a) => [a.question_id, a.value]));
  const ratings = f.questions.filter((q) => q.kind === "rating").map((q) => Number(valueOf.get(q.id)));
  return {
    result: VERDICT_NAMES[f.result],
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
/** The list says something about the rounds of people at these steps. Others are read when their panel opens. */
const STEPS_WITH_ROUNDS: Step[] = ["schedule_pending", "scheduled", "conducted", "feedback_pending", "feedback_submitted", "on_hold"];
/** Here the list shows what they expect to be paid. */
const STEPS_WITH_PAY: Step[] = ["screened", "approval_pending", "call_pending", "called", "offer_sent"];
const mayReadRounds = (me: Me) => (["interviews.read", "my_interview_feedback.create", "candidates.read"] as const).some((p) => can(me, p));

async function toRound(me: Me, i: InterviewOut): Promise<Round> {
  const path = `${BASE}/interviews/${i.id}`;
  const isOver = new Date(i.ends_at).getTime() <= Date.now();
  const isMine = i.panel_ids.includes(me.id);
  const feedback = isOver && i.feedback_complete ? await orElse(api.get<FeedbackOut>(`${path}/feedback/`), null) : null;
  const [skips, access] = await Promise.all([
    !feedback && (isMine || can(me, "candidates.read") || can(me, "interviews.read")) ? orElse(api.get<Skip[]>(`${path}/skips/`), []) : [],
    feedback?.confidential && can(me, "confidential_feedback.read")
      ? orElse(api.get<AccessOut[]>(`${path}/feedback/access/`), [])
      : [],
  ]);
  return {
    ...toBooking(i),
    emails: i.emails,
    feedback: feedback && toFeedback(feedback),
    skip: skips.at(-1) ?? null,
    access: access.map(toAccess),
    whole: true,
  };
}

const toAccess = (a: AccessOut): Access => ({ managerId: a.manager_id, status: a.status });
const toBooking = (i: Omit<InterviewOut, "status" | "emails">) => ({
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
  tookPlace: i.took_place,
  complete: i.feedback_complete,
  feedbackNeeded: i.feedback_required,
});

function toListedRound(me: Me, i: ListedRoundOut): Round {
  const isOver = new Date(i.ends_at).getTime() <= Date.now();
  const feedback: Feedback | null =
    isOver && i.result ? { result: VERDICT_NAMES[i.result], note: "", average: null, answers: [], confidential: !!i.confidential } : null;
  const seesSkips = i.panel_ids.includes(me.id) || can(me, "candidates.read") || can(me, "interviews.read");
  return {
    ...toBooking(i),
    emails: [],
    feedback,
    skip: !feedback && seesSkips ? i.skip : null,
    access: feedback?.confidential ? i.access.map(toAccess) : [],
    whole: false,
  };
}

export async function loadRounds(me: Me, applicationId: string): Promise<Round[]> {
  if (!mayReadRounds(me)) return [];
  const interviews = await orElse(api.get<InterviewOut[]>(`${BASE}/applications/${applicationId}/interviews/`), []);
  const booked = interviews.filter((i) => i.status === "scheduled").sort((a, b) => a.round - b.round);
  return Promise.all(booked.map((i) => toRound(me, i)));
}

/** Lists have only the outcome of each round, or no rounds at all. */
export const isWhole = (rounds: Round[]) => rounds.length > 0 && rounds.every((r) => r.whole);

/* ---------- loading ---------- */
/** The lists of candidates, rounds and calls allow this many on a page. */
const MANY = 500;
type LatestCall = Pick<CallOut, "expected_pay" | "notice_period_days">;
function addCall(c: Candidate, call: LatestCall | undefined) {
  c.expectedPay = call?.expected_pay ?? null;
  // what they said on the phone is newer than what they wrote when they applied
  c.noticeDays = call?.notice_period_days ?? c.noticeDays;
}

/** Rounds and pay of everybody, in a few requests. They are asked for while the list of people is still on its way. */
const completeList = (me: Me, people: Promise<Map<string, Candidate>>) => [
  mayReadRounds(me)
    ? Promise.all([people, orElse(everyPage<ListedRoundOut>(`${BASE}/interviews/`, {}, MANY), [])]).then(([byId, rounds]) => {
        // they come in the order of the rounds
        for (const round of rounds) byId.get(round.application_id)?.rounds.push(toListedRound(me, round));
      })
    : null,
  can(me, "calls.read")
    ? Promise.all([
        people,
        everyPage<LatestCall & { application_id: string }>(`${BASE}/screening-calls/latest/`, {}, MANY),
      ]).then(([byId, calls]) => {
        for (const call of calls) {
          const candidate = byId.get(call.application_id);
          if (candidate) addCall(candidate, call);
        }
      })
    : null,
];

/** The same for one candidate who changed, with their whole rounds, so an open panel is up to date at once. */
const completeOne = (me: Me, c: Candidate) => [
  STEPS_WITH_ROUNDS.includes(c.step)
    ? loadRounds(me, c.id).then((rounds) => {
        c.rounds = rounds;
      })
    : null,
  can(me, "calls.read") && STEPS_WITH_PAY.includes(c.step)
    ? api.get<{ items: CallOut[] }>(`${BASE}/applications/${c.id}/calls/?limit=1`).then(({ items }) => addCall(c, items[0]))
    : null,
];

/** Adds the reviews to do and the calls to make. Rounds and pay come from completeList or completeOne. */
async function addWork(me: Me, byId: Map<string, Candidate>) {
  const candidates = [...byId.values()];
  const at = (...steps: Step[]) => candidates.filter((c) => steps.includes(c.step));
  await Promise.all([
    can(me, "my_reviews.update") && at("shortlist_pending").some((c) => c.reviewerId === me.id)
      ? everyPage<{ id: string; application_id: string }>(`${BASE}/reviews/mine/`, { status: "pending" }).then((reviews) => {
          for (const review of reviews) {
            const candidate = byId.get(review.application_id);
            if (candidate) candidate.myReviewId = review.id;
          }
        })
      : null,
    can(me, "calls.read") && at("screening_pending").length
      ? everyPage<CallOut>(`${BASE}/screening-callbacks/`, { through: "2100-01-01T00:00:00Z" }).then((calls) => {
          for (const call of calls) {
            const candidate = byId.get(call.application_id);
            if (candidate) candidate.callbackAt = call.callback_at;
          }
        })
      : null,
  ]);
}

async function loadJobs(me: Me, applications: Promise<ApplicationOut[]>): Promise<Job[]> {
  if (can(me, "jobs.update")) {
    const [jobs, channels] = await Promise.all([everyPage<JobOut>(`${BASE}/jobs/`), loadChannels()]);
    return jobs.map((job) => toJob(job, channels.get(job.id) ?? []));
  }
  // reviewers and interviewers may not list jobs, but their candidates say which jobs they are for
  return [...new Map((await applications).map((a) => [a.job_id, a])).values()].map((a) =>
    toJob(
      {
        ...a,
        id: a.job_id,
        title: a.job_title,
        location: a.job_location,
        status: a.job_status,
        opened_at: a.job_opened_at,
        closed_at: a.job_closed_at,
        description: "",
      },
      [],
    ),
  );
}

/** The platforms of every job, by the id of the job. */
async function loadChannels(): Promise<Map<string, Channel[]>> {
  const order: Platform[] = ["career_page", "linkedin", "indeed"];
  const byJob = new Map<string, Channel[]>();
  for (const c of await api.get<(ChannelOut & { job_id: string })[]>(`${BASE}/channels/`)) {
    const channel = { platform: c.platform, status: c.status, applicationPath: c.application_path };
    byJob.set(c.job_id, [...(byJob.get(c.job_id) ?? []), channel]);
  }
  for (const channels of byJob.values()) channels.sort((a, b) => order.indexOf(a.platform) - order.indexOf(b.platform));
  return byJob;
}

/** What waits for the signed-in person, most urgent first. */
export const loadTodo = async (): Promise<Todo[]> =>
  (await orElse(api.get<TodoOut[]>(`${BASE}/todo/`), [])).map((t) => ({
    kind: t.kind,
    jobId: t.job_id,
    onboardingId: t.onboarding_id,
    jobTitle: t.job_title,
    versionNo: t.version_no,
    versions: t.versions,
    step: t.step,
    round: t.round,
    count: t.count,
    since: t.since,
    candidateId: t.application_id,
    candidateName: t.candidate_name,
    interviewId: t.interview_id,
  }));

export async function loadHiring(me: Me): Promise<{ jobs: Job[]; candidates: Candidate[]; todo: Todo[] }> {
  if (!usesRecruitment(me)) return { jobs: [], candidates: [], todo: [] };
  const applications = orElse(everyPage<ApplicationOut>(`${BASE}/applications/`, {}, MANY), []);
  const people = applications.then((list) => new Map(list.map((a) => [a.id, toCandidate(a)])));
  const [jobs, byId, todo] = await Promise.all([
    loadJobs(me, applications),
    people,
    loadTodo(),
    people.then((found) => addWork(me, found)),
    ...completeList(me, people),
  ]);
  return { jobs, candidates: [...byId.values()], todo };
}

/** One candidate again after a change, or null when this person can no longer see them. */
export async function loadCandidate(me: Me, id: string): Promise<Candidate | null> {
  const application = await orElse(api.get<ApplicationOut>(`${BASE}/applications/${id}/`), null);
  if (!application) return null;
  const candidate = toCandidate(application);
  await Promise.all([...completeOne(me, candidate), addWork(me, new Map([[candidate.id, candidate]]))]);
  return candidate;
}

export const DEFAULT_CONFIG: Config = {
  reviewHours: 24,
  feedbackHours: { manager: 12, hr: null, admin: 24 },
  rounds: [],
  reminderTime: "09:00",
};

interface ReviewSettingsOut {
  review_hours: number;
  feedback_manager_hours: number | null;
  feedback_hr_hours: number | null;
  feedback_admin_hours: number | null;
}
interface InterviewSettingsOut {
  rounds: { name: string; questions: QuestionOut[] }[];
  reminder_time: string;
}

export async function loadConfig(me: Me): Promise<Config> {
  const [reviews, interviews] = await Promise.all([
    isSuperAdmin(me) || can(me, "review_assignments.create") ? api.get<ReviewSettingsOut>(`${BASE}/settings/recruitment/`) : null,
    mayReadRounds(me) || can(me, "feedback_forms.read") || isSuperAdmin(me) ? api.get<InterviewSettingsOut>(`${BASE}/settings/interviews/`) : null,
  ]);
  return {
    ...DEFAULT_CONFIG,
    ...(reviews && {
      reviewHours: reviews.review_hours,
      feedbackHours: { manager: reviews.feedback_manager_hours, hr: reviews.feedback_hr_hours, admin: reviews.feedback_admin_hours },
    }),
    ...(interviews && {
      rounds: interviews.rounds.map((r) => ({ name: r.name, questions: r.questions.map(toQuestion) })),
      reminderTime: interviews.reminder_time.slice(0, 5),
    }),
  };
}

/* ---------- settings ---------- */
export const saveReviewSettings = (reviewHours: number, { manager, hr, admin }: FeedbackHours) =>
  api.patch(`${BASE}/settings/recruitment/`, {
    review_hours: reviewHours,
    feedback_manager_hours: manager,
    feedback_hr_hours: hr,
    feedback_admin_hours: admin,
  });

/** Replaces every round, so send them all. */
export const saveInterviewSettings = ({ rounds, reminderTime }: Pick<Config, "rounds" | "reminderTime">) =>
  api.put(`${BASE}/settings/interviews/`, {
    rounds: rounds.map((r) => ({ name: r.name, questions: r.questions.map(fromQuestion) })),
    reminder_time: reminderTime,
  });

export const saveQuestions = (round: number, questions: Question[]) =>
  api.put(`${BASE}/interview-rounds/${round}/questions/`, { questions: questions.map(fromQuestion) });

/* ---------- feedback forms of one job ---------- */
type JobRoundOut = { name: string; questions: QuestionOut[]; own: boolean }[];
const toJobForms = (rounds: JobRoundOut): JobRoundForm[] =>
  rounds.map((r) => ({ name: r.name, questions: r.questions.map(toQuestion), own: r.own }));
const formsPath = (jobId: string) => `${BASE}/jobs/${jobId}/feedback-forms/`;

export const loadJobForms = async (jobId: string) => toJobForms(await api.get<JobRoundOut>(formsPath(jobId)));
export const saveJobForm = async (jobId: string, round: number, questions: Question[]) =>
  toJobForms(await api.put<JobRoundOut>(`${formsPath(jobId)}${round}/`, { questions: questions.map(fromQuestion) }));
export const dropJobForm = async (jobId: string, round: number) =>
  toJobForms(await api.delete<JobRoundOut>(`${formsPath(jobId)}${round}/`));

/* ---------- jobs ---------- */
export interface JobDraft {
  title: string;
  departmentId: string;
  managerId: string | null;
  hrOwnerId: string | null;
  location: string;
  description: string;
  status: JobStatus;
}
const fromJobDraft = (d: JobDraft) => ({
  title: d.title.trim(),
  department_id: d.departmentId,
  hiring_manager_id: d.managerId,
  hr_owner_id: d.hrOwnerId,
  location: d.location.trim(),
  description: d.description.trim(),
  status: d.status,
});

/** Last part of the job's public address, unique even for two jobs with the same title. */
const slugOf = (title: string) =>
  `${
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 90) || "job"
  }-${newRequestId().slice(0, 6)}`;

/**
 * Opens a job, or the next version of an earlier one. It goes live on the career page,
 * and the other platforms wait to be posted by hand.
 */
export async function createJob(draft: JobDraft, platforms: Platform[], versionOf?: string) {
  const job = await api.post<JobOut>(versionOf ? `${BASE}/jobs/${versionOf}/versions/` : `${BASE}/jobs/`, {
    ...fromJobDraft(draft),
    slug: slugOf(draft.title),
  });
  await setChannel(job.id, "career_page", "live");
  for (const platform of ["linkedin", "indeed"] as const) {
    if (!platforms.includes(platform)) await setChannel(job.id, platform, "closed");
  }
  return job.id;
}
export const updateJob = (id: string, draft: JobDraft) => api.patch(`${BASE}/jobs/${id}/`, fromJobDraft(draft));
export const setChannel = (jobId: string, platform: Platform, status: Channel["status"]) =>
  api.patch(`${BASE}/jobs/${jobId}/channels/${platform}/`, { status });

/* ---------- reviews ---------- */
/** Sends chosen resumes to managers to shortlist. Someone who already had one of them no longer has to. */
export const assignReviews = (requestId: string, shares: { reviewer_id: string; application_ids: string[] }[]) =>
  api.post(`${BASE}/reviews/assign-selected/`, { request_id: requestId, shares });
export const decideReview = (reviewId: string, decision: "shortlist" | "not_shortlist" | "other_role", jobId?: string) =>
  api.post(`${BASE}/reviews/${reviewId}/decision/`, { request_id: newRequestId(), decision, suggested_job_id: jobId });
export const loadOpenJobs = () => everyPage<{ id: string; title: string; location: string }>(`${BASE}/review-jobs/`);

/* ---------- steps ---------- */
/** What HR picks by hand. "back" returns someone who was rejected or withdrew to the step they left. */
export type Move = "schedule_pending" | "call_pending" | "on_hold" | "rejected" | "withdrawn" | "back";
/** Moves people who are all at the same step: everyone or nobody. Refused when someone else was faster. */
export const moveCandidates = (requestId: string, [first, ...others]: Candidate[], to: Move, reason?: string) =>
  api.post(`${BASE}/moves/`, {
    request_id: requestId,
    application_ids: [first, ...others].map((c) => c.id),
    from_step: first.step,
    round: placeOf(first).round,
    to,
    reason: reason || null,
  });

/** Asks one person to approve these people for an interview. Whoever was asked before no longer has to. */
export const askApproval = (requestId: string, ids: string[], approverId: string) =>
  api.post(`${BASE}/approvals/request/`, { request_id: requestId, application_ids: ids, approver_id: approverId });
export const answerApproval = (requestId: string, id: string, decision: "approved" | "declined", reason?: string) =>
  api.post(`${BASE}/applications/${id}/approval/`, { request_id: requestId, decision, reason: reason || null });

/* ---------- offer ---------- */
export type OfferCallResult = "communicated" | "no_answer" | "declined";
const offer = (path: string) => (requestId: string, id: string, values: object) =>
  api.post(`${BASE}/applications/${id}/${path}/`, { ...values, request_id: requestId });
export const logOfferCall = (requestId: string, id: string, outcome: OfferCallResult, reason?: string) =>
  offer("offer-calls")(requestId, id, { outcome, reason: reason || null });
export const sendOfferEmail: (
  requestId: string,
  id: string,
  email: { template_id: string | null; subject: string; body: string; values: Record<string, string> },
) => Promise<unknown> = offer("offer-email");
export const saveOfferAnswer: (
  requestId: string,
  id: string,
  answer: { answer: "accepted" | "rejected"; joining_on?: string | null; reason?: string | null },
) => Promise<unknown> = offer("offer-answer");
export const saveJoining: (
  requestId: string,
  id: string,
  joining: { result: "joined" | "did_not_join" | "date"; joining_on?: string | null; reason?: string | null },
) => Promise<unknown> = offer("joining");

/* ---------- calls ---------- */
export type CallDraft = Partial<Omit<CallOut, "id" | "application_id" | "called_by" | "called_at">> &
  Pick<CallOut, "outcome"> & { city?: string | null; experience_years?: number | null; approver_id?: string | null };
export const logCall = (requestId: string, id: string, call: CallDraft) =>
  api.post(`${BASE}/applications/${id}/calls/`, { ...call, request_id: requestId });

/* ---------- interviews ---------- */
export interface Slot {
  starts_at: string;
  ends_at: string;
}
export const scheduleInterview = (requestId: string, id: string, round: number, panel: string[], slot: Slot, feedbackNeeded: boolean) =>
  api.post(`${BASE}/applications/${id}/interviews/`, { request_id: requestId, round, panel_ids: panel, feedback_needed: feedbackNeeded, ...slot });
export const moveInterview = (requestId: string, round: Round, panel: string[], slot: Slot, feedbackNeeded: boolean, reason: string) =>
  api.post(`${BASE}/interviews/${round.id}/reschedule/`, {
    request_id: requestId,
    expected_revision: round.revision,
    reason,
    panel_ids: panel,
    feedback_needed: feedbackNeeded,
    ...slot,
  });
export const cancelInterview = (requestId: string, round: Round, reason: string) =>
  api.post(`${BASE}/interviews/${round.id}/cancel/`, { request_id: requestId, expected_revision: round.revision, reason });
/** The interviewer says whether the interview happened. If not, it has to be booked again. */
export const confirmInterview = (requestId: string, round: Round, tookPlace: boolean, reason?: string) =>
  api.post(`${BASE}/interviews/${round.id}/confirm/`, { request_id: requestId, took_place: tookPlace, reason: reason || null });
export const retryInvite = (round: Round) => api.post(`${BASE}/interviews/${round.id}/retry-sync/`);
export const applicationOfInterview = async (id: string) =>
  (await api.get<{ application_id: string }>(`${BASE}/interviews/${id}/`)).application_id;

/* ---------- feedback ---------- */
export interface FeedbackDraft {
  answers: { question_id: string; value: boolean | number | string }[];
  note: string;
  result: "cleared" | "rejected" | "clarified";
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
  emails: { id: string; kind: EmailKind | "offer"; subject: string; status: string; created_at: string }[];
}
interface HistoryOut {
  stages: {
    from_stage: string | null;
    to_stage: string;
    round: number | null;
    changed_by: string | null;
    reason: string | null;
    changed_at: string;
  }[];
  job_moves: { from_job_id: string; to_job_id: string; moved_by: string; moved_at: string }[];
}

interface OfferCallOut {
  called_by: string;
  called_at: string;
  outcome: OfferCallResult;
}
const OFFER_CALLS: Record<OfferCallResult, string> = {
  communicated: "Offer Call: Offer Communicated",
  no_answer: "Offer Call: No Answer",
  declined: "Offer Call: Offer Declined",
};
/** Steps at which emails or offer calls may exist. */
const STEPS_WITH_OFFER: Step[] = ["call_pending", "called", "offer_sent", "on_hold", "accepted", "offer_rejected", "did_not_join"];

export async function loadFile(me: Me, candidate: Candidate): Promise<CandidateFile> {
  const path = `${BASE}/applications/${candidate.id}`;
  const inOffer = isStaff(me) && STEPS_WITH_OFFER.includes(candidate.step);
  const [application, history, calls, rounds, emails, offerCalls] = await Promise.all([
    api.get<ApplicationOut>(`${path}/`),
    api.get<HistoryOut>(`${path}/history/`),
    can(me, "calls.read") ? orElse(everyPage<CallOut>(`${path}/calls/`), []) : [],
    isWhole(candidate.rounds) ? candidate.rounds : loadRounds(me, candidate.id),
    inOffer || (isStaff(me) && candidate.step === "rejected") ? everyPage<CandidateFile["emails"][number]>(`${path}/emails/`) : [],
    inOffer ? api.get<OfferCallOut[]>(`${path}/offer-calls/`) : [],
  ]);
  return {
    resumes: application.resumes ?? [],
    calls,
    rounds,
    emails,
    history: [
      ...history.stages.map((s) => ({ title: stepLabel(s.to_stage, s.round), note: s.reason, by: s.changed_by, at: s.changed_at })),
      ...offerCalls.map((c) => ({ title: OFFER_CALLS[c.outcome], note: null, by: c.called_by, at: c.called_at })),
      ...history.job_moves.map((m) => ({ title: "Moved to Another Job", note: null, by: m.moved_by, at: m.moved_at })),
    ].sort((a, b) => a.at.localeCompare(b.at)),
  };
}
export const resumeUrl = (file: ResumeFile, download = false) => `${BASE}/resumes/${file.id}/content/${download ? "?download=true" : ""}`;

/* ---------- email templates ---------- */
export interface Template {
  id: string;
  key: string;
  name: string;
  subject: string;
  body: string;
  is_active: boolean;
}
export const loadTemplates = () => api.get<Template[]>(`${BASE}/email-templates/`);
export type TemplateKind = "offer" | "candidate_rejection" | "candidate_on_hold";
export const isKind = (template: Template, kind: TemplateKind) => template.key.startsWith(kind);
export const createTemplate = (kind: TemplateKind, t: Pick<Template, "name" | "subject" | "body">) =>
  api.post(`${BASE}/email-templates/`, { ...t, key: `${kind}_${newRequestId().slice(0, 8)}` });
export const updateTemplate = (id: string, t: Partial<Pick<Template, "name" | "subject" | "body" | "is_active">>) =>
  api.patch(`${BASE}/email-templates/${id}/`, t);
/** Emails about where someone stands. The offer email is written in its own window. */
export type EmailKind = "rejection" | "on_hold";
const EMAIL_PATHS: Record<EmailKind, string> = { rejection: "rejection-email", on_hold: "on-hold-email" };
/** values are for the variables that are not filled in automatically. */
export const sendCandidateEmail = (kind: EmailKind, requestId: string, id: string, templateId: string, values: Record<string, string>) =>
  api.post(`${BASE}/applications/${id}/${EMAIL_PATHS[kind]}/`, { request_id: requestId, template_id: templateId, values });

/** An email the system sends by itself. The key says when and to whom, like "scheduled_candidate". */
export interface AutomaticEmail extends EmailDraft {
  key: string;
  name: string;
  reader: "candidate" | "interviewer" | "manager" | "hr" | "admin" | "joiner";
  is_active: boolean;
  is_custom: boolean;
  updated_at: string | null;
  default_subject: string;
  default_html: string;
  placeholders: { name: string; label: string; in_subject: boolean }[];
}
export interface EmailDraft {
  subject: string;
  html: string;
}
const AUTOMATIC = `${BASE}/automatic-emails`;
export const loadAutomaticEmails = () => api.get<AutomaticEmail[]>(`${AUTOMATIC}/`);
export const saveAutomaticEmail = (key: string, email: EmailDraft & { is_active: boolean }) => api.put(`${AUTOMATIC}/${key}/`, email);
let logo: Promise<string> | undefined;
const logoData = () =>
  (logo ??= fetch("/pravi-logo.png")
    .then((response) => response.blob())
    .then(
      (blob) =>
        new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(blob);
        }),
    ));
/** The logo travels inside a sent email. The preview gets it written in, because its frame may not load it from this site. */
export async function previewAutomaticEmail(key: string, draft: EmailDraft): Promise<EmailDraft> {
  const page = await api.post<EmailDraft>(`${AUTOMATIC}/${key}/preview/`, draft);
  return page.html.includes("cid:logo@pravi") ? { ...page, html: page.html.replaceAll("cid:logo@pravi", await logoData()) } : page;
}
export const testAutomaticEmail = (key: string, draft: EmailDraft) => api.post(`${AUTOMATIC}/${key}/test/`, draft);
export const sendInterviewEmailAgain = (round: Round, emailId: string) =>
  api.post(`${BASE}/interviews/${round.id}/emails/${emailId}/send-again/`);

/* ---------- candidates from a ZIP of resumes ---------- */
export interface ZipResume {
  /** Its path in the ZIP. */
  file: string;
  full_name: string;
  email: string;
  phone: string;
  city: string;
  experience_years: number | null;
  notice_period_days: number | null;
  class_10: string;
  class_12: string;
  degree: string;
  masters: string;
  skills: string[];
  /** Why this file cannot be added. */
  problem: string | null;
  was_read: boolean;
  already_applied: boolean;
}
export interface ZipPerson {
  file: string;
  full_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  experience_years: number | null;
  notice_period_days: number | null;
  class_10: string | null;
  class_12: string | null;
  degree: string | null;
  masters: string | null;
  skills: string[];
  referred_by: PersonId | null;
}
/** Who the resumes in a ZIP seem to be from. Saves nothing. */
export async function readResumeZip(jobId: string, file: File) {
  const form = new FormData();
  form.set("job_id", jobId);
  form.set("file", file);
  return (await api.post<{ resumes: ZipResume[] }>(`${BASE}/resume-zips/read/`, form)).resumes;
}
/** The same ZIP again, with the list HR checked. */
export function addFromZip(requestId: string, jobId: string, channel: "referral" | "import", file: File, people: ZipPerson[]) {
  const form = new FormData();
  form.set("job_id", jobId);
  form.set("request_id", requestId);
  form.set("channel", channel);
  form.set("people", JSON.stringify(people));
  form.set("file", file);
  return api.post<{ added: number; already_applied: string[] }>(`${BASE}/resume-zips/`, form);
}

/** A page or list that this person may not open. */
export const isMissing = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 403);
