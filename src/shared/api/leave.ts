/** Leave, holidays and balances. These paths do not end with "/". */
import { api, query } from "./client";

const BASE = "/api/v1/hrms";

export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

/** How much of a single day. Longer leave has Middays. */
export type DayPart = "full" | "first_half" | "second_half";

/** Leave of more than one day can leave out the first half of its first day, and the second half of its last. */
export interface Middays {
  starts_midday: boolean;
  ends_midday: boolean;
}

/** Days off on the date itself. The person takes one a year, for either, without approval. */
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
export interface Leave extends Middays {
  id: string;
  employee_id: string;
  employee_name: string | null;
  leave_type: "leave" | SpecialDay;
  /** null for ordinary leave. */
  leave_type_name: string | null;
  /** How many of the days the balance does not cover. null for people who were only copied in. */
  unpaid_days: string | null;
  /** What was asked for, when only part of it was approved. */
  asked_from_day: string | null;
  asked_to_day: string | null;
  asked_days: string | null;
  from_day: string;
  to_day: string;
  day_part: DayPart;
  days: string;
  status: LeaveStatus;
  /** null when the leave needed no approval. */
  approver_id: string | null;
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
  reason: string | null;
  /** null for people who were only copied in. */
  decision_note: string | null;
  cc_employees: { employee_id: string; name: string }[];
  /** Only for the people who decide. */
  applicant_available_balance?: string;
}
export interface Balance {
  /** false when ordinary leave was removed, and only types counts. */
  leave_is_active: boolean;
  available_balance: string;
  annual_entitlement: string;
  total_taken: string;
  pending_days: string;
  remaining_after_pending: string;
  /** Of approved leave. */
  unpaid_days: string;
  /** The other leave types with a balance. The numbers above are ordinary leave. */
  types: TypeBalance[];
  /** Leave that is asked for when the occasion comes, such as a bereavement. days is the most each time, 0 sets no number. */
  occasion_types: { leave_type_id: string; name: string; days: number; year_left: number | null }[];
  /** This year's days. null when only the balance may be seen, or when the policy does not give the date itself this year. */
  birthday_leave: SpecialLeave | null;
  anniversary_leave: SpecialLeave | null;
}
export interface TypeBalance {
  leave_type_id: string;
  name: string;
  total_taken: string;
  pending_days: string;
  remaining_after_pending: string;
  unpaid_days: string;
}
export interface SpecialLeave {
  status: "credited" | "not_credited" | "day_off" | "no_date_of_birth" | "no_wedding_date" | "too_early" | "on_birthday" | "other_taken";
  day: string | null;
}
/** One line in the table of everyone's balances. */
export interface BalanceRow {
  employee_id: string;
  employee_name: string;
  job_title: string;
  team_name: string | null;
  leave_is_active: boolean;
  total_taken: string;
  pending_days: string;
  remaining_after_pending: string;
  unpaid_days: string;
  types: TypeBalance[];
}
export type LeaveEvery = "month" | "quarter" | "half_year" | "year";
/** What ordinary leave and every other type have. */
export interface LeaveNumbers {
  /** Given each time. */
  leave_days: number;
  leave_every: LeaveEvery;
  /** The day of the first month of each period, from 1 to 28. */
  leave_credit_day: number;
  /** null for a birthday or anniversary on the date itself. */
  leave_next_credit: string | null;
  /** The schedule in use until the chosen one starts. */
  leave_now: { days: number; every: LeaveEvery; until: string } | null;
  /** null carries every unused day over. */
  leave_carry_limit: number | null;
}
export interface LeavePolicy extends LeaveNumbers {
  /** Which Saturdays of a month are off, from 1 to 5. Only a super admin changes them. */
  saturdays_off: number[];
  /** false when ordinary leave was removed. */
  leave_is_active: boolean;
  escalate_after_days: number;
}
export interface LeaveType extends LeaveNumbers {
  id: string;
  name: string;
  /** Set for birthday and wedding anniversary. */
  special: SpecialDay | null;
  /** One day off on the date itself. The numbers are for when that is switched off. */
  on_date: boolean;
  /** No balance: leave_days is the most days each time, and 0 sets no number. */
  per_occasion: boolean;
  /** A type of the policy with rules of its own. */
  standard: "bereavement" | "maternity" | "paternity" | "wfh" | "comp_off" | null;
  /** Most days in a calendar year, for work from home. */
  year_limit: number | null;
  /** on_date was changed, and what was chosen before counts until this day. */
  other_way_until: string | null;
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
  /** null for ordinary leave. */
  leave_type_name: string | null;
  period: string | null;
  note: string | null;
  created_by: string;
  created_at: string;
}
export interface Preview {
  working_days: string;
  unpaid_days: string;
  excluded_days: { day: string; reason: string; name: string | null }[];
}
export interface CalendarLeave {
  id: string;
  employee_id: string;
  employee_name: string;
  from_day: string;
  to_day: string;
  day_part: DayPart | null;
  starts_midday: boolean | null;
  ends_midday: boolean | null;
  days: string | null;
  leave_type_name: string | null;
  unpaid_days: string | null;
  status: LeaveStatus;
  /** Work from home: they are at work, not away. */
  working: boolean;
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
  saturdays_off: number[];
  holidays: Holiday[];
  /** Oneself and the people whose leave one manages, also those without leave. */
  people: CalendarPerson[];
  /** Birthdays and anniversaries: the day, never the year. on_leave where the person takes it off and one may know. */
  birthdays: { employee_id: string; employee_name: string; day: string; leave_type: SpecialDay; on_leave: boolean }[];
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
const numbersOf = ({ leave_days, leave_every, leave_credit_day, leave_carry_limit }: LeaveNumbers) => ({
  leave_days,
  leave_every,
  leave_credit_day,
  leave_carry_limit,
});
export const savePolicy = (policy: LeavePolicy) =>
  api.patch<LeavePolicy>(`${BASE}/leave/settings`, {
    ...numbersOf(policy),
    escalate_after_days: policy.escalate_after_days,
    saturdays_off: policy.saturdays_off,
  });
export const loadTypes = () => api.get<LeaveType[]>(`${BASE}/leave/types`);
/** renamed is only for the people who may add types. */
export const saveType = (type: LeaveType, renamed: boolean) =>
  api.patch<LeaveType>(`${BASE}/leave/types/${type.id}`, {
    // without a balance only the days and the name are kept
    ...(type.per_occasion ? { leave_days: type.leave_days, ...(type.year_limit === null ? {} : { year_limit: type.year_limit }) } : numbersOf(type)),
    ...(renamed ? { name: type.name } : {}),
    ...(type.special ? { on_date: type.on_date } : {}),
  });
/** "now" gives everyone the days of the current period at once, "next" waits for the next period. */
export const addType = (type: { name: string; starts: "now" | "next" } & Omit<LeaveNumbers, "leave_now" | "leave_next_credit">) =>
  api.post<LeaveType>(`${BASE}/leave/types`, type);
/** Ordinary leave has this in place of an id. */
export const ORDINARY = "ordinary";
export const removeType = (id: string) => api.delete(`${BASE}/leave/types/${id}`);
/** Brings back a type of the leave policy, with the numbers and balances it had. */
export const restoreType = (id: string) => api.post(`${BASE}/leave/types/${id}/restore`);
/** The types of the leave policy that were removed. */
export const loadRemoved = () => api.get<LeaveType[]>(`${BASE}/leave/types/removed`);
/** Who decides the next request of the person who is signed in. employee_id is null when nobody has to. */
export const loadApprover = () => api.get<{ employee_id: string | null; name: string | null; with_hr: boolean }>(`${BASE}/leave/approver`);

export const loadBalance = (employeeId?: string) => api.get<Balance>(`${BASE}/leave/balance${query({ employee_id: employeeId })}`);
export const loadBalances = () => api.get<BalanceRow[]>(`${BASE}/leave/balances`);
/** With the birthday and anniversary days, which the list leaves out unless they are asked for. */
export const loadMine = async () => {
  const lists = await Promise.all(
    [undefined, "birthday", "anniversary"].map((leave_type) => all<Leave>(`${BASE}/leave/requests`, { scope: "mine", leave_type })),
  );
  return lists.flat().sort((a, b) => b.requested_at.localeCompare(a.requested_at));
};
/** What choosing a day means for the person who is signed in, when it is their birthday or wedding anniversary. */
export interface OwnDay {
  leave_type: SpecialDay | null;
  status: "none" | "available" | "used" | "day_off" | "closed" | "has_leave";
  used_on: string | null;
}
export const loadOwnDay = (day: string) => api.get<OwnDay>(`${BASE}/leave/own-day${query({ day })}`);
export const takeOwnDay = (day: string) => api.post<Leave>(`${BASE}/leave/own-day`, { day });
/** All leave of the people one manages, whatever became of it, with their birthday and anniversary leave. */
export const loadTeamHistory = async () => {
  const lists = await Promise.all(
    (["leave", "birthday", "anniversary"] as const).map((leave_type) => all<Leave>(`${BASE}/leave/requests`, { scope: "team", leave_type })),
  );
  return lists.flat();
};
export const loadApprovals = (status: LeaveStatus) => all<Leave>(`${BASE}/leave/approvals`, { status });
export const loadRequest = (id: string) => api.get<LeaveDetail>(`${BASE}/leave/requests/${id}`);
/** The Approve button of an email. The key in its link proves that the email was sent to this approver. */
export const acceptFromEmail = (id: string, key: string) => api.post(`${BASE}/leave/approvals/${id}/accept-from-email`, { key });
export const loadApproval = (id: string) => api.get<LeaveDetail>(`${BASE}/leave/approvals/${id}`);

interface NewDays extends Middays {
  from_day: string;
  to_day: string;
  day_part: DayPart;
  leave_type_id: string | null;
}
export const previewDays = (days: NewDays) => api.post<Preview>(`${BASE}/leave/calculate-days`, days);
interface NewLeave extends NewDays {
  reason: string;
  cc_employee_ids: string[];
  /** The unpaid days the person was shown and agreed to. */
  accept_unpaid: string;
}
/** Documents go with the request. Nobody can add one later. */
export function requestLeave({ cc_employee_ids, ...values }: NewLeave, files: File[]) {
  if (!files.length) return api.post<Leave>(`${BASE}/leave/requests`, { ...values, cc_employee_ids });
  const form = new FormData();
  Object.entries(values).forEach(([name, value]) => value !== null && form.set(name, String(value)));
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
export interface Part {
  from_day: string;
  to_day: string;
  /** A half, for a request of one full day. */
  day_part?: DayPart;
}
/** The other days are refused, so the note says why. */
export const approvePart = (id: string, part: Part, note: string) =>
  api.post(`${BASE}/leave/approvals/${id}/approve`, { ...part, decision_note: note });
export const previewPart = (id: string, part: Part) =>
  api.post<{ working_days: string; unpaid_days: string }>(`${BASE}/leave/approvals/${id}/calculate-part`, part);
export const rejectLeave = (id: string, note: string) =>
  api.post(`${BASE}/leave/approvals/${id}/reject`, { decision_note: note });

export const loadCalendar = (from: string, to: string) =>
  api.get<CalendarFeed>(`${BASE}/leave/calendar${query({ from_day: from, to_day: to })}`);

export const loadHolidays = (from: string, to: string) =>
  api.get<Holiday[]>(`${BASE}/holidays${query({ from_day: from, to_day: to })}`);
export const saveHoliday = (id: string | null, values: { day: string; name: string }) =>
  id ? api.patch(`${BASE}/holidays/${id}`, values) : api.post(`${BASE}/holidays`, values);
export const deleteHoliday = (id: string) => api.delete(`${BASE}/holidays/${id}`);

/** Everyone's birthdays and anniversaries in the next weeks. */
export interface Celebration {
  employee_id: string;
  employee_name: string;
  leave_type: SpecialDay;
  day: string;
}
export const loadCelebrations = () => api.get<Celebration[]>(`${BASE}/leave/celebrations`);

/** Gives someone their day, for one who cannot take it themselves. */
export const creditSpecialDay = (employeeId: string, kind: SpecialDay) =>
  api.post(`${BASE}/leave/birthdays`, { employee_id: employeeId, leave_type: kind });
export const loadLedger = (employeeId: string) => all<LedgerEntry>(`${BASE}/leave/ledger`, { employee_id: employeeId });
export const correctBalance = (employeeId: string, typeId: string | null, days: number, note: string) =>
  api.post(`${BASE}/leave/ledger/corrections`, { employee_id: employeeId, leave_type_id: typeId, days, note });
