/** Documents from the onboarding of people who work here already. */
import { api } from "./client";
import type { AnswerState, JoinerFile } from "./onboarding";

const BASE = "/api/v1/my-documents";

export interface StaffDocument {
  id: string;
  label: string;
  help: string;
  is_required: boolean;
  max_files: number;
  /** The day they promised it for. */
  later_on: string | null;
  state: AnswerState;
  /** What HR wants corrected. */
  reason: string | null;
  files: JoinerFile[];
  can_change: boolean;
}

export const loadMyDocuments = () => api.get<StaffDocument[]>(`${BASE}/`);
export const uploadDocument = (id: string, file: File) => {
  const form = new FormData();
  form.set("file", file);
  return api.post<StaffDocument>(`${BASE}/${id}/files/`, form);
};
export const removeDocument = (id: string, fileId: string) => api.delete<StaffDocument[]>(`${BASE}/${id}/files/${fileId}/`);
export const myDocumentUrl = (fileId: string) => `${BASE}/files/${fileId}/`;
/** For HR. onboarding_id is empty for people who started before there was an onboarding. */
export const loadEmployeeDocuments = (employeeId: string) =>
  api.get<{ onboarding_id: string | null; documents: StaffDocument[] }>(`/api/v1/onboarding/employees/${employeeId}/`);
