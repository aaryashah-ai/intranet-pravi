import type { JoinerStatus } from "@/shared/api/onboarding";

/** What the screens work with. lib/api turns the backend's answers into these. */

/** Colour of someone's initials. "guest" is everyone outside the company. */
export type Tone = "hr" | "mgr" | "emp" | "admin" | "guest";

export type AccountRole = "employee" | "hr" | "admin" | "super_admin";

/** The id of an employee record. */
export type PersonId = string;

export type MeetingProvider = "google_meet" | "zoom" | "in_person";

/** Someone who works here. Everyone who is signed in may see this much. */
export interface Colleague {
  id: PersonId;
  userId: string;
  name: string;
  jobTitle: string;
  teamId: string | null;
  team: string | null;
  department: string | null;
  managerId: PersonId | null;
  /** Manages a team, even if no one reports to them directly. */
  leadsTeam: boolean;
  tone: Tone;
}

/** The person who is signed in. */
export interface Me {
  userId: string;
  /** Employee id, or "" for an account without an employee record. */
  id: PersonId;
  name: string;
  email: string;
  role: AccountRole;
  permissions: string[];
  company_domain: string;
}

/* ---------- jobs ---------- */
export type JobStatus = "draft" | "open" | "on_hold" | "closed";
export type Platform = "career_page" | "linkedin" | "indeed";

export interface Channel {
  platform: Platform;
  status: "to_post" | "live" | "closed";
  /** Page on this site, with the code that says where the applicant came from. */
  applicationPath: string;
}

export interface Job {
  id: string;
  title: string;
  department: string;
  departmentId: string;
  /** Who shortlists its resumes. */
  managerId: PersonId | null;
  /** User id of the HR person who runs it. null means all of HR. */
  hrOwnerId: string | null;
  /** First version of the same job. null on the first one itself. */
  versionOf: string | null;
  versionNo: number;
  location: string;
  description: string;
  status: JobStatus;
  /** First day it was open. null while it is a draft. */
  openedAt: string | null;
  closedAt: string | null;
  channels: Channel[];
}

/* ---------- candidates ---------- */
/** The one step a candidate is at, as the backend names it. lib/stages groups and labels them. */
export type Step =
  | "applied"
  | "shortlist_pending"
  | "shortlisted"
  | "screening_pending"
  | "screened"
  | "approval_pending"
  | "schedule_pending"
  | "scheduled"
  | "conducted"
  | "feedback_pending"
  | "feedback_submitted"
  | "call_pending"
  | "called"
  | "offer_sent"
  | "on_hold"
  | "accepted"
  | "offer_rejected"
  | "did_not_join"
  | "rejected"
  | "withdrawn";

export type QuestionType = "agreement" | "rating" | "yes_no" | "written";

export interface Question {
  id: string;
  label: string;
  type: QuestionType;
}

export interface Feedback {
  /** "Clarified, Yes" means the interviewer is not sure. */
  result: "Cleared" | "Rejected" | "Clarified, Yes";
  note: string;
  /** Average of the rating questions, out of 5. null when the form has none. */
  average: number | null;
  answers: { label: string; value: string; written: boolean }[];
  confidential: boolean;
}

export interface Skip {
  id: string;
  status: "pending" | "approved" | "declined" | "excused";
  reason: string;
}

export interface Access {
  managerId: PersonId;
  status: "pending" | "granted" | "declined" | "withdrawn";
}

/** An email about an interview. Only people who see every interview get these. */
export interface InterviewEmail {
  id: string;
  kind: "scheduled" | "rescheduled" | "cancelled";
  /** A name, or "Candidate". */
  recipient: string;
  status: "queued" | "sent" | "failed";
  error: string | null;
  sent_at: string | null;
  can_resend: boolean;
}

/** One booked interview. Cancelled ones are left out. */
export interface Round {
  id: string;
  /** 1, 2, 3 ... */
  number: number;
  interviewerIds: PersonId[];
  /** With time zone, as the backend sends them. */
  startsAt: string;
  endsAt: string;
  provider: MeetingProvider;
  link: string | null;
  /** The backend refuses a change made against an older revision. */
  revision: number;
  invite: "pending" | "synced" | "failed";
  emails: InterviewEmail[];
  /** The form as it was when the interview was booked. */
  questions: Question[];
  /** null until the interviewer says whether it happened. */
  tookPlace: boolean | null;
  /** Feedback is in, or nobody has to give it. */
  complete: boolean;
  /** HR can book a round without asking for feedback. */
  feedbackNeeded: boolean;
  feedback: Feedback | null;
  /** Latest request to skip feedback. */
  skip: Skip | null;
  /** Managers who asked for, or were given, confidential feedback. Only for those who decide. */
  access: Access[];
  /** false in lists, which leave out the answers, the emails and the form of others. The panel reads the whole round. */
  whole: boolean;
}

export interface Candidate {
  /** Application id: the same person can apply to two jobs. */
  id: string;
  name: string;
  email: string;
  phone: string | null;
  jobId: string;
  jobTitle: string;
  source: string;
  /** The employee who referred them. */
  referredBy: PersonId | null;
  step: Step;
  stepSince: string;
  /** Interview round they are in, or reached. */
  round: number | null;
  /** Where someone who was rejected or withdrew returns to. */
  leftStep: Step | null;
  appliedAt: string;
  experience: number | null;
  city: string | null;
  noticeDays: number | null;
  degree: string | null;
  masters: string | null;
  skills: string[];
  class10: string | null;
  class12: string | null;
  /** Who has to act next: employees, or the account of the HR person in charge. Empty means all of HR. */
  holderIds: string[];
  /** Who has to shortlist them. */
  reviewerId: PersonId | null;
  /** Who was last asked whether they may be interviewed, and the answer. */
  approverId: PersonId | null;
  approval: "pending" | "approved" | "declined" | null;
  approvalReason: string | null;
  /** Set when the signed-in person has to decide on this resume. */
  myReviewId: string | null;
  /** When HR promised to call back. */
  callbackAt: string | null;
  /** Last call about the offer, and the last offer email. */
  offerCall: "communicated" | "no_answer" | "declined" | null;
  offerCalledAt: string | null;
  offerEmail: "queued" | "sent" | "failed" | null;
  joiningOn: string | null;
  joinedAt: string | null;
  /** An employee account was made for them after they joined. */
  hasEmployee: boolean;
  /** Their onboarding, once HR has started it. */
  onboarding: { id: string; status: JoinerStatus } | null;
  /** From the last screening call. Only for those who may see pay. */
  expectedPay: number | null;
  rounds: Round[];
}

/* ---------- to-do ---------- */
export type TodoKind =
  | "applied"
  | "shortlist"
  | "screening"
  | "callback"
  | "screened"
  | "approval"
  | "schedule"
  | "interview"
  | "confirm"
  | "feedback"
  | "skip_request"
  | "decide"
  | "offer_call"
  | "offer_email"
  | "offer_email_failed"
  | "offer_answer"
  | "on_hold"
  | "joining"
  | "posting"
  | "onboarding_start"
  | "onboarding_help"
  | "onboarding_verify"
  | "onboarding_late"
  | "onboarding_document"
  | "onboarding_missing";

/** One line of work for the signed-in person. Similar work on one job is one line. */
export interface Todo {
  kind: TodoKind;
  /** Empty for onboarding, which is about a person. */
  jobId: string | null;
  onboardingId: string | null;
  jobTitle: string;
  versionNo: number;
  /** How many versions the job has. */
  versions: number;
  step: Step | null;
  round: number | null;
  count: number;
  /** Waiting since, or when the interview starts. */
  since: string;
  /** The candidate waiting longest. */
  candidateId: string | null;
  candidateName: string | null;
  interviewId: string | null;
}

/* ---------- settings ---------- */
export interface RoundConfig {
  name: string;
  questions: Question[];
}

/** The form a job uses for a round. */
export interface JobRoundForm extends RoundConfig {
  /** false while the job uses the standard form. */
  own: boolean;
}

export interface FeedbackHours {
  manager: number | null;
  hr: number | null;
  admin: number | null;
}
export interface Config {
  reviewHours: number;
  /** Hours after an interview without feedback until each is told. null sends nothing. */
  feedbackHours: FeedbackHours;
  /** The standard forms, which a job can replace with its own. Empty until a super admin sets them up. */
  rounds: RoundConfig[];
  /** HH:MM in India. */
  reminderTime: string;
}

export interface Department {
  id: string;
  name: string;
  headId: PersonId | null;
  active: boolean;
}

export interface AppData {
  people: Colleague[];
  departments: Department[];
  /** Who can be given resumes, and who can interview, with where they like to meet. */
  reviewers: PersonId[];
  interviewers: { id: PersonId; provider: MeetingProvider }[];
  config: Config;
  jobs: Job[];
  candidates: Candidate[];
  todo: Todo[];
}

/* ---------- notifications ---------- */
export interface NotificationItem {
  id: string;
  /** "recruitment", or what happened to leave, such as "leave.approved". */
  kind: string;
  title: string;
  /** Page it is about. */
  href: string;
  tab: "ATS" | "HRMS";
  createdAt: string;
  read: boolean;
}
