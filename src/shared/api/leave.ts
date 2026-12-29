/** Leave, holidays and balances. These paths do not end with "/". */
import { api, query } from "./client";

const BASE = "/api/v1/hrms";

export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface Leave {
  id: string;
  employee_id: string;
  employee_name: string | null;
  from_day: string;
  to_day: string;
  days: string;
  status: LeaveStatus;
  approver_id: string;
  approver_name: string | null;
  escalated_at: string | null;
  requested_at: string;
  decided_at: string | null;
}
export interface LeaveDetail extends Leave {
  /** null for people who were only copied in. */
  reason: string | null;
  decision_note: string | null;
  decided_by_name: string | null;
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
}
export interface LeavePolicy {
  leave_days_per_quarter: number;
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
  status: LeaveStatus;
}
export interface CalendarFeed {
  holidays: Holiday[];
  /** A free day off for each person. Everyone sees the day, never the year. */
  birthdays: { employee_id: string; employee_name: string; day: string }[];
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
export const savePolicy = (policy: LeavePolicy) => api.patch<LeavePolicy>(`${BASE}/leave/settings`, policy);

export const loadBalance = (employeeId?: string) => api.get<Balance>(`${BASE}/leave/balance${query({ employee_id: employeeId })}`);
export const loadMine = () => all<Leave>(`${BASE}/leave/requests`, { scope: "mine" });
export const loadEveryone = () => all<Leave>(`${BASE}/leave/requests`, { scope: "all" });
export const loadApprovals = (status: LeaveStatus) => all<Leave>(`${BASE}/leave/approvals`, { status });
export const loadRequest = (id: string) => api.get<LeaveDetail>(`${BASE}/leave/requests/${id}`);
export const loadApproval = (id: string) => api.get<LeaveDetail>(`${BASE}/leave/approvals/${id}`);

export const previewDays = (from: string, to: string) =>
  api.post<Preview>(`${BASE}/leave/calculate-days`, { from_day: from, to_day: to });
export const requestLeave = (values: { from_day: string; to_day: string; reason: string; cc_employee_ids: string[] }) =>
  api.post<Leave>(`${BASE}/leave/requests`, values);
export const cancelLeave = (id: string) => api.post(`${BASE}/leave/requests/${id}/cancel`, {});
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

export const loadLedger = (employeeId: string) => all<LedgerEntry>(`${BASE}/leave/ledger`, { employee_id: employeeId });
export const correctBalance = (employeeId: string, days: number, note: string) =>
  api.post(`${BASE}/leave/ledger/corrections`, { employee_id: employeeId, days, note });
