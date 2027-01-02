import type { AccountRole, Me, Tone } from "./types";

/** What a person may do, as `area.action`. The backend checks every one of them again. Their names and what they need come from it. */
export type Permission =
  | "people.read" | "people.create" | "people.update" | "people.delete"
  | "personal_details.read" | "personal_details.update"
  | "user_roles.update"
  | "departments.read" | "departments.create" | "departments.update" | "departments.delete"
  | "onboarding.read" | "onboarding.create" | "onboarding.update" | "onboarding.delete"
  | "joiner_verification.update"
  | "onboarding_forms.read" | "onboarding_forms.create" | "onboarding_forms.update" | "onboarding_forms.delete"
  | "leave_requests.read" | "leave_approvals.update"
  | "leave_balances.read" | "leave_balances.update"
  | "leave_policy.update"
  | "leave_types.create" | "leave_types.update" | "leave_types.delete"
  | "holidays.create" | "holidays.update" | "holidays.delete"
  | "jobs.read" | "jobs.create" | "jobs.update" | "jobs.delete"
  | "candidates.read" | "candidates.create" | "candidates.update"
  | "offers.read" | "offers.create" | "offers.update"
  | "review_assignments.create" | "my_reviews.update"
  | "interviews.read" | "interviews.create" | "interviews.update" | "interviews.delete"
  | "my_interview_feedback.create"
  | "calls.read" | "calls.create"
  | "confidential_feedback.read" | "confidential_feedback.update"
  | "feedback_forms.read" | "feedback_forms.update"
  | "email_templates.read" | "email_templates.create" | "email_templates.update" | "email_templates.delete"
  | "assistant.create" | "assistant_usage.read";

export const can = (me: Me, permission: Permission) => me.permissions.includes(permission);

export const canAny = (me: Me, ...permissions: Permission[]) => permissions.some((p) => can(me, p));

/** Moves candidates between stages. */
export const isStaff = (me: Me) => can(me, "candidates.update");
export const isSuperAdmin = (me: Me) => me.role === "super_admin";
export const canLogCalls = (me: Me) => me.role === "hr" && can(me, "calls.create");
export const usesRecruitment = (me: Me) =>
  canAny(me, "jobs.read", "candidates.read", "my_reviews.update", "my_interview_feedback.create", "interviews.read");
export const usesPeople = (me: Me) => canAny(me, "people.read", "departments.read", "onboarding.read", "onboarding_forms.read");

export const seesBalances = (me: Me) => can(me, "leave_balances.read");

/** HR and admins run the accounts of employees and HR. Those of admins are for super admins. The backend checks this too. */
const runsPeople = (me: Me) => isSuperAdmin(me) || me.role === "admin" || me.role === "hr";
/** Whether this person may open and change accounts with this role, or give the role to someone. */
export const mayManageRole = (me: Me, role: AccountRole) =>
  isSuperAdmin(me) || (role !== "super_admin" && role !== "admin");
/** Whether this person may give someone a built-in role. Anything but Employee needs "Roles of people". */
export const mayGiveRole = (me: Me, role: AccountRole) =>
  role === "employee" || (mayManageRole(me, role) && can(me, "user_roles.update") && runsPeople(me));
/** Only a super admin gives access beyond the role. The backend checks this too. */
export const mayGiveMore = isSuperAdmin;

export const ROLE_NAMES: Record<AccountRole, string> = {
  employee: "Employee",
  hr: "HR",
  admin: "Admin",
  super_admin: "Super Admin",
};

/** One line on what each role is for. */
export const ROLE_NOTES: Record<AccountRole, string> = {
  super_admin: "Full access, and decides what others can do.",
  admin: "Runs accounts, teams, hiring and holidays, and sees leave balances.",
  hr: "Runs hiring, leave, balances and people's records.",
  employee: "Their own profile, leave and work.",
};

export const roleTone = (role: AccountRole): Tone => (role === "hr" ? "hr" : role === "employee" ? "emp" : "admin");
