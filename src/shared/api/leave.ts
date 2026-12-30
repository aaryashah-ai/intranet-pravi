/** Leave, holidays and balances. These paths do not end with "/". */
import { api, query } from "./client";

const BASE = "/api/v1/hrms";

export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

/** Leave is for whole days, or for one half of a single day. */
export type DayPart = "full" | "first_half" | "second_half";

/** Days off on the date itself. They are credited, never asked for. */
export type SpecialDay = "birthday" | "anniversary";

export interface LeaveDocument {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
}
/** The latest request to withdraw approved leave. Until someone agrees, the leave stays approved. */
export interface Withdrawal {
  id: string;
  status: "pending" | "approved" | "rejected";
  reason: string;
  approver_name: string;
  escalated_at: string | null;
  decision_note: string | null;
}
export interface Leave {
  id: string;
  employee_id: string;
  employee_name: string | null;
  leave_type: "leave" | SpecialDay;
  from_day: string;
  to_day: string;
  day_part: DayPart;
  days: string;
  status: LeaveStatus;
  approver_id: string;
  approver_name: string | null;
  escalated_at: string | null;
  requested_at: string;
  decided_at: string | null;
  decided_by_name: string | null;
  /** Those this person may open. null right after a change, when they are not read again. */
  documents: LeaveDocument[] | null;
  /** null when there never was one, and for people who were only copied in. */
  withdrawal: Withdrawal | null;
}
export interface LeaveDetail extends Leave {
  /** null for people who were only copied in. */
  reason: string | null;
  decision_note: string | null;
  cc_employees: { employee_id: string; name: string }[];
  /** Only for the people who decide. */
  applicant_available_balance?: string;
}
export interface Balance {
  available_balance: string;
  annual_entitlement: string;
  total_taken: string;
  pending_days: string;
  remaining_after_pending: string;
  /** This year's days. null when only the balance may be seen. */
  birthday_leave: SpecialLeave | null;
  anniversary_leave: SpecialLeave | null;
}
export interface SpecialLeave {
  status: "credited" | "not_credited" | "day_off" | "no_date_of_birth" | "no_wedding_date" | "too_early" | "on_birthday";
  day: string | null;
}
/** One line in the table of everyone's balances. */
export interface BalanceRow {
  employee_id: string;
  employee_name: string;
  job_title: string;
  team_name: string | null;
  total_taken: string;
  pending_days: string;
  remaining_after_pending: string;
}
export type LeaveEvery = "month" | "quarter" | "half_year" | "year";
export interface LeavePolicy {
  /** Given each time. */
  leave_days: number;
  leave_every: LeaveEvery;
  /** The schedule in use until the chosen one starts. */
  leave_now: { days: number; every: LeaveEvery; until: string } | null;
  leave_carry_limit: number;
  escalate_after_days: number;
}
export interface Holiday {
  id: string;
  day: string;
  name: string;
}
export interface LedgerEntry {
  id: string;
  days: string;
  kind: "quarter_credit" | "leave_taken" | "year_end_expiry" | "correction";
  period: string | null;
  note: string | null;
  created_by: string;
  created_at: string;
}
export interface Preview {
  working_days: string;
  excluded_days: { day: string; reason: string; name: string | null }[];
}
export interface CalendarLeave {
  id: string;
  employee_id: string;
  employee_name: string;
  from_day: string;
  to_day: string;
  day_part: DayPart | null;
  days: string | null;
  status: LeaveStatus;
  documents: LeaveDocument[];
  withdrawal: Withdrawal | null;
}
export interface CalendarPerson {
  employee_id: string;
  employee_name: string;
  job_title: string;
  team_id: string | null;
  team_name: string | null;
}
export interface CalendarFeed {
  holidays: Holiday[];
  /** Oneself and the people whose leave one manages, also those without leave. */
  people: CalendarPerson[];
  /** A free day off for each of these people: the day, never the year. */
  birthdays: { employee_id: string; employee_name: string; day: string; leave_type: SpecialDay }[];
  /** Waiting and approved leave: one's own, and that of the people one manages. */
  leaves: CalendarLeave[];
}

const MOST = 200;

/** These lists come without a total, so read until a page is not full. */
async function all<T>(path: string, values: Parameters<typeof query>[0]): Promise<T[]> {
  const items: T[] = [];
  for (;;) {
    const page = await api.get<T[]>(path + query({ ...values, limit: MOST, offset: items.length }));
    items.push(...page);
    if (page.length < MOST) return items;
  }
}

export const loadPolicy = () => api.get<LeavePolicy>(`${BASE}/leave/settings`);
export const savePolicy = ({ leave_days, leave_every, leave_carry_limit, escalate_after_days }: LeavePolicy) =>
  api.patch<LeavePolicy>(`${BASE}/leave/settings`, { leave_days, leave_every, leave_carry_limit, escalate_after_days });

export const loadBalance = (employeeId?: string) => api.get<Balance>(`${BASE}/leave/balance${query({ employee_id: employeeId })}`);
export const loadBalances = () => api.get<BalanceRow[]>(`${BASE}/leave/balances`);
export const loadMine = () => all<Leave>(`${BASE}/leave/requests`, { scope: "mine" });
/** All leave of the people one manages, whatever became of it, with their birthday and anniversary leave. */
export const loadTeamHistory = async () => {
  const lists = await Promise.all(
    (["leave", "birthday", "anniversary"] as const).map((leave_type) => all<Leave>(`${BASE}/leave/requests`, { scope: "team", leave_type })),
  );
  return lists.flat();
};
export const loadApprovals = (status: LeaveStatus) => all<Leave>(`${BASE}/leave/approvals`, { status });
export const loadRequest = (id: string) => api.get<LeaveDetail>(`${BASE}/leave/requests/${id}`);
/** The Accept button of an email. The key in its link proves that the email was sent to this approver. */
export const acceptFromEmail = (id: string, key: string) => api.post(`${BASE}/leave/approvals/${id}/accept-from-email`, { key });
export const loadApproval = (id: string) => api.get<LeaveDetail>(`${BASE}/leave/approvals/${id}`);

export const previewDays = (from: string, to: string, part: DayPart) =>
  api.post<Preview>(`${BASE}/leave/calculate-days`, { from_day: from, to_day: to, day_part: part });
interface NewLeave {
  from_day: string;
  to_day: string;
  day_part: DayPart;
  reason: string;
  cc_employee_ids: string[];
}
/** Documents go with the request. Nobody can add one later. */
export function requestLeave({ cc_employee_ids, ...values }: NewLeave, files: File[]) {
  if (!files.length) return api.post<Leave>(`${BASE}/leave/requests`, { ...values, cc_employee_ids });
  const form = new FormData();
  Object.entries(values).forEach(([name, value]) => form.set(name, value));
  cc_employee_ids.forEach((id) => form.append("cc_employee_ids", id));
  files.forEach((file) => form.append("files", file));
  return api.post<Leave>(`${BASE}/leave/requests/with-documents`, form);
}
export const documentUrl = (id: string) => `${BASE}/leave/documents/${id}/content`;
export const cancelLeave = (id: string) => api.post(`${BASE}/leave/requests/${id}/cancel`, {});
export const askToWithdraw = (leaveId: string, reason: string) => api.post(`${BASE}/leave/requests/${leaveId}/withdrawals`, { reason });
export const approveWithdrawal = (id: string) => api.post(`${BASE}/leave/withdrawals/${id}/approve`, {});
export const rejectWithdrawal = (id: string, note: string) =>
  api.post(`${BASE}/leave/withdrawals/${id}/reject`, { decision_note: note });
export const approveLeave = (id: string) => api.post(`${BASE}/leave/approvals/${id}/approve`, {});
export const rejectLeave = (id: string, note: string) =>
  api.post(`${BASE}/leave/approvals/${id}/reject`, { decision_note: note });

export const loadCalendar = (from: string, to: string) =>
  api.get<CalendarFeed>(`${BASE}/leave/calendar${query({ from_day: from, to_day: to })}`);

export const loadHolidays = (from: string, to: string) =>
  api.get<Holiday[]>(`${BASE}/holidays${query({ from_day: from, to_day: to })}`);
export const saveHoliday = (id: string | null, values: { day: string; name: string }) =>
  id ? api.patch(`${BASE}/holidays/${id}`, values) : api.post(`${BASE}/holidays`, values);
export const deleteHoliday = (id: string) => api.delete(`${BASE}/holidays/${id}`);

/** Birthdays and anniversaries in the next weeks: one's own, and those of the people whose leave one manages. */
export interface Celebration {
  employee_id: string;
  employee_name: string;
  leave_type: SpecialDay;
  day: string;
}
export const loadCelebrations = () => api.get<Celebration[]>(`${BASE}/leave/celebrations`);

/** For the days that are not credited by themselves, such as one that had passed when its date was added. */
export const creditSpecialDay = (employeeId: string, kind: SpecialDay) =>
  api.post(`${BASE}/leave/birthdays`, { employee_id: employeeId, leave_type: kind });
export const loadLedger = (employeeId: string) => all<LedgerEntry>(`${BASE}/leave/ledger`, { employee_id: employeeId });
export const correctBalance = (employeeId: string, days: number, note: string) =>
  api.post(`${BASE}/leave/ledger/corrections`, { employee_id: employeeId, days, note });
