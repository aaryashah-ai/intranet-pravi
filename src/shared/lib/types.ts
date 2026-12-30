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
  managerId: PersonId | null;
  location: string;
  description: string;
  status: JobStatus;
  channels: Channel[];
}

/* ---------- candidates ---------- */
export type Stage =
  | "Applied"
  | "In review"
  | "Shortlisted"
  | "Screened"
  | "Interviewing"
  | "Offer"
  | "Hired"
  | "Rejected"
  | "On hold"
  | "Withdrawn";

export type QuestionType = "agreement" | "rating" | "yes_no" | "written";

export interface Question {
  id: string;
  label: string;
  type: QuestionType;
}

export interface Feedback {
  result: "Cleared" | "Rejected";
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
  /** The form as it was when the interview was booked. */
  questions: Question[];
  /** Feedback is in, or nobody has to give it. */
  complete: boolean;
  feedback: Feedback | null;
  /** Latest request to skip feedback. */
  skip: Skip | null;
  /** Managers who asked for, or were given, confidential feedback. Only for those who decide. */
  access: Access[];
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
  stage: Stage;
  appliedAt: string;
  experience: number | null;
  city: string | null;
  noticeDays: number | null;
  degree: string | null;
  masters: string | null;
  class10: string | null;
  class12: string | null;
  /** Who has the resume now. */
  reviewerId: PersonId | null;
  /** Set when the signed-in person has to decide on this resume. */
  myReviewId: string | null;
  /** When HR promised to call back. */
  callbackAt: string | null;
  /** From the last screening call. Only for those who may see pay. */
  expectedPay: number | null;
  rounds: Round[];
}

/* ---------- settings ---------- */
export interface RoundConfig {
  name: string;
  questions: Question[];
}

export interface Config {
  screeningCall: boolean;
  reviewHours: number;
  mainReviewerId: PersonId | null;
  helperReviewerId: PersonId | null;
  /** The same rounds for every job. Empty until a super admin sets them up. */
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
}

/* ---------- notifications ---------- */
export interface NotificationItem {
  id: string;
  title: string;
  /** Page it is about. */
  href: string;
  tab: "ATS" | "HRMS";
  createdAt: string;
  read: boolean;
}
