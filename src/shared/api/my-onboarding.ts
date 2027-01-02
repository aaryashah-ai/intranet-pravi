/** The onboarding forms of the signed-in new joiner. */
import { api } from "./client";
import type { JoinerFile, JoinerStatus, QuestionKind } from "./onboarding";

const BASE = "/api/v1/my-onboarding";

export interface OwnAnswer {
  id: string;
  /** Name of the form that asks this. */
  form: string;
  fills: string | null;
  label: string;
  help: string;
  kind: QuestionKind;
  choices: string[];
  is_required: boolean;
  may_come_later: boolean;
  max_files: number;
  value: string | null;
  later_on: string | null;
  /** What HR wants corrected. */
  reason: string | null;
  files: JoinerFile[];
  can_change: boolean;
  is_corrected: boolean;
}

export interface OwnForms {
  practice: boolean;
  status: JoinerStatus;
  full_name: string;
  job_title: string;
  joining_on: string | null;
  due_on: string;
  hr_name: string;
  submitted_at: string | null;
  notice: { version: string; text: string };
  /** Empty after they were sent. */
  answers: OwnAnswer[];
}

export const loadOwnForms = () => api.get<OwnForms>(`${BASE}/`);
export const saveAnswer = (id: string, values: { value: string } | { later_on: string | null }) =>
  api.patch<OwnAnswer>(`${BASE}/answers/${id}/`, values);
export const uploadFile = (id: string, file: File) => {
  const form = new FormData();
  form.set("file", file);
  return api.post<OwnAnswer>(`${BASE}/answers/${id}/files/`, form);
};
export const removeFile = (id: string, fileId: string) => api.delete<OwnAnswer>(`${BASE}/answers/${id}/files/${fileId}/`);
export const submitForms = (noticeVersion: string) =>
  api.post<{ status: JoinerStatus }>(`${BASE}/submit/`, { notice_version: noticeVersion, agree: true });
/** A file the new joiner uploaded, to look at or to keep. */
export const ownFileUrl = (fileId: string) => `${BASE}/files/${fileId}/`;
