import { api, query } from "./client";
import type { AccountRole } from "@/shared/lib/types";

const BASE = "/api/v1/onboarding";

export type JoinerStatus = "creating" | "needs_help" | "sent" | "to_verify" | "sent_back" | "done" | "stopped";
export type QuestionKind = "text" | "long_text" | "phone" | "date" | "choice" | "file";

/** What happened, or would happen in production. Only practice mode sends these. */
export interface Would {
  title: string;
  detail: string;
}

export interface JoinerRow {
  id: string;
  application_id: string | null;
  is_practice: boolean;
  status: JoinerStatus;
  full_name: string;
  job_title: string;
  joining_on: string | null;
  due_on: string;
  required: number;
  answered: number;
  problem: string | null;
  company_email: string;
}

export interface ToStart {
  application_id: string;
  full_name: string;
  job_title: string;
  joining_on: string | null;
}

export interface JoinerFile {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

export type AnswerState = "open" | "ok" | "again";
export interface JoinerAnswer {
  id: string;
  /** Name of the form that asks this. */
  form: string;
  fills: string | null;
  label: string;
  kind: QuestionKind;
  is_required: boolean;
  value: string | null;
  later_on: string | null;
  files: JoinerFile[];
  state: AnswerState;
  reason: string | null;
}

export interface Joiner {
  id: string;
  application_id: string | null;
  is_practice: boolean;
  status: JoinerStatus;
  full_name: string;
  contact_email: string;
  job_title: string;
  joining_on: string | null;
  team_id: string | null;
  team_name: string | null;
  manager_id: string | null;
  manager_name: string | null;
  due_on: string;
  hr_name: string;
  company_email: string;
  company_domain: string;
  role: AccountRole;
  google_by_hand: boolean;
  google_id: string | null;
  has_signed_in: boolean;
  problem: string | null;
  can_create: boolean;
  answers: JoinerAnswer[];
}

export interface JoinerResult {
  joiner: Joiner;
  would: Would[];
}

export interface TeamChoice {
  id: string;
  name: string;
  department_id: string;
  manager_id: string | null;
}

export interface OnboardingSetup {
  practice: boolean;
  teams: TeamChoice[];
  company_domain: string;
  /** Somebody who accepted an offer in the ATS. */
  candidate: {
    full_name: string;
    job_title: string;
    contact_email: string | null;
    joining_on: string | null;
    suggested_email: string | null;
  } | null;
}

/** What HR decides when somebody starts. */
export interface OnboardingPlan {
  role: AccountRole;
  team_id: string | null;
  manager_id: string | null;
  due_on: string | null;
}

export interface Question {
  id: string | null;
  /** The field of the employee record that the answer goes into. */
  fills: string | null;
  label: string;
  help: string;
  kind: QuestionKind;
  choices: string[];
  is_required: boolean;
  may_come_later: boolean;
  max_files: number;
}

/** A form that HR can send to a new joiner. */
export interface FormTemplate {
  id: string;
  name: string;
  /** Already chosen when onboarding starts. */
  is_default: boolean;
  questions: Question[];
}

/** A template as it is, or with a name and questions of its own for one person. Without an id it was made for that person. */
export type ChosenForm = { id: string } | { id: string | null; name: string; questions: Question[] };

export const loadJoiners = () => api.get<{ practice: boolean; can_start: boolean; items: JoinerRow[]; to_start: ToStart[] }>(`${BASE}/`);
export const loadOnboardingSetup = (applicationId?: string) =>
  api.get<OnboardingSetup>(`${BASE}/setup/${query({ application_id: applicationId })}`);
export const loadJoiner = (id: string) => api.get<Joiner>(`${BASE}/${id}/`);
export const startJoiner = (
  values: OnboardingPlan & {
    application_id: string | null;
    full_name?: string;
    job_title?: string;
    contact_email?: string;
    joining_on: string | null;
    /** The part before the @. */
    company_name: string;
    create_google: boolean;
    /** The forms they fill in, in this order. */
    forms: ChosenForm[];
  },
) => api.post<JoinerResult>(`${BASE}/`, values);
export const changeJoiner = (
  id: string,
  values: Partial<Pick<Joiner, "contact_email" | "joining_on" | "team_id" | "manager_id" | "due_on" | "role">>,
) => api.patch<JoinerResult>(`${BASE}/${id}/`, values);
/** The email with how to sign in. */
export const sendSignInAgain = (id: string) => api.post<JoinerResult>(`${BASE}/${id}/send/`);
/** Practice mode only: the page that the email would link to. */
export const practiceLink = async (id: string) => (await api.post<{ path: string }>(`${BASE}/${id}/practice-link/`)).path;
export const checkAnswers = (id: string, answerIds: string[], state: AnswerState, reason: string | null = null) =>
  api.post<JoinerResult>(`${BASE}/${id}/check/`, { answer_ids: answerIds, state, reason });
export const sendBack = (id: string) => api.post<JoinerResult>(`${BASE}/${id}/send-back/`);
/** Whether a company address is free, or a free one for a name. */
export const checkAddress = (values: { name: string } | { full_name: string }, applicationId?: string | null) =>
  api.get<{ email: string | null; free: boolean }>(`${BASE}/address/${query({ ...values, application_id: applicationId })}`);
export const verifyJoiner = (id: string, joiningOn: string | null) => api.post<JoinerResult>(`${BASE}/${id}/verify/`, { joining_on: joiningOn });
export const tryAccountAgain = (id: string, values: { google_by_hand: boolean; company_name: string | null }) =>
  api.post<JoinerResult>(`${BASE}/${id}/try-again/`, values);
export const stopJoiner = (id: string) => api.post<JoinerResult>(`${BASE}/${id}/stop/`);
export const joinerFileUrl = (fileId: string) => `${BASE}/files/${fileId}/`;
export const loadForms = () => api.get<FormTemplate[]>(`${BASE}/forms/`);
/** Without an id it becomes a new template. */
export const saveForm = (id: string | null, values: Omit<FormTemplate, "id">) =>
  id ? api.put<FormTemplate>(`${BASE}/forms/${id}/`, values) : api.post<FormTemplate>(`${BASE}/forms/`, values);
export const removeForm = (id: string) => api.delete<void>(`${BASE}/forms/${id}/`);
