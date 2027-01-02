import type { AccountRole, Me, Tone } from "./types";

/** Powers a person can hold. The backend checks every one of them again. */
export type Permission =
  | "jobs.manage"
  | "candidates.manage"
  | "reviews.assign"
  | "reviews.do"
  | "interviews.schedule"
  | "interviews.take"
  | "calls.log"
  | "pay.view"
  | "feedback.confidential"
  | "forms.edit"
  | "templates.edit"
  | "people.manage"
  | "onboarding.manage"
  | "departments.manage"
  | "leave.view"
  | "leave.requests"
  | "leave.approve"
  | "leave.manage"
  | "leave.types"
  | "holidays.manage"
  | "ai.use"
  | "ai.manage";

export const can = (me: Me, permission: Permission) => me.permissions.includes(permission);

/** Sees every candidate and moves them between stages. */
export const isStaff = (me: Me) => can(me, "candidates.manage");
export const isSuperAdmin = (me: Me) => me.role === "super_admin";
export const canLogCalls = (me: Me) => me.role === "hr" && can(me, "calls.log");
export const usesRecruitment = (me: Me) =>
  (["jobs.manage", "candidates.manage", "reviews.do", "interviews.take", "interviews.schedule"] as const).some((p) => can(me, p));
export const usesPeople = (me: Me) => can(me, "people.manage") || can(me, "departments.manage") || can(me, "onboarding.manage");

/** Access that is of no use without the other one. The backend checks this too. */
const NEEDS: Partial<Record<Permission, Permission>> = { "calls.log": "pay.view", "leave.approve": "leave.requests", "leave.types": "leave.manage" };
/** Adds or takes out one power, together with what it needs or what needs it. */
export function switchPower(chosen: Permission[], power: Permission, included: Permission[] = []): Permission[] {
  if (chosen.includes(power)) return chosen.filter((p) => p !== power && NEEDS[p] !== power);
  const needed = NEEDS[power];
  return [...chosen, ...(needed && !chosen.includes(needed) && !included.includes(needed) ? [needed] : []), power];
}
/** Leaves out what cannot work because something it needs is missing. */
export const usable = (chosen: Permission[], included: Permission[]) =>
  chosen.filter((p) => !NEEDS[p] || chosen.includes(NEEDS[p]) || included.includes(NEEDS[p]));

export const seesBalances = (me: Me) => can(me, "leave.view") || can(me, "leave.manage");

/** HR and admins run the accounts of employees and HR. Those of admins are for super admins. The backend checks this too. */
const runsPeople = (me: Me) => isSuperAdmin(me) || me.role === "admin" || me.role === "hr";
/** Whether this person may open and change accounts with this role, or give the role to someone. */
export const mayManageRole = (me: Me, role: AccountRole) =>
  isSuperAdmin(me) || (role !== "super_admin" && role !== "admin");
/** Whether this person may give someone a built-in role. */
export const mayGiveRole = (me: Me, role: AccountRole) => mayManageRole(me, role) && (runsPeople(me) || role === "employee");
/** Only a super admin gives access beyond the role. The backend checks this too. */
export const mayGiveMore = isSuperAdmin;

export const ROLE_NAMES: Record<AccountRole, string> = {
  employee: "Employee",
  hr: "HR",
  admin: "Admin",
  super_admin: "Super admin",
};

/** One line on what each role is for. */
export const ROLE_NOTES: Record<AccountRole, string> = {
  super_admin: "Full access, and decides what others can do.",
  admin: "Runs accounts, teams, hiring and holidays, and sees leave balances.",
  hr: "Runs hiring, leave, balances and people's records.",
  employee: "Their own profile, leave and work.",
};

export const roleTone = (role: AccountRole): Tone => (role === "hr" ? "hr" : role === "employee" ? "emp" : "admin");

/** Permissions by the part of the portal they belong to. */
export const PERMISSION_GROUPS: { title: string; note: string; powers: Permission[] }[] = [
  {
    title: "Recruitment",
    note: "Jobs, candidates and interviews in the ATS.",
    powers: [
      "jobs.manage", "candidates.manage", "reviews.assign", "reviews.do", "interviews.schedule", "interviews.take",
      "calls.log", "pay.view", "feedback.confidential", "forms.edit", "templates.edit",
    ],
  },
  { title: "HRMS", note: "Everyone can ask for leave. This is for running it.", powers: ["leave.requests", "leave.approve", "leave.view", "leave.manage", "leave.types", "holidays.manage"] },
  { title: "General", note: "Accounts, departments and teams.", powers: ["people.manage", "onboarding.manage", "departments.manage"] },
  { title: "Assistant", note: "Ask सारथी only shows what the person may see anyway.", powers: ["ai.use", "ai.manage"] },
];

export const PERMISSION_NAMES: Record<Permission, string> = {
  "jobs.manage": "Create and post jobs",
  "candidates.manage": "See every candidate and move them on",
  "reviews.assign": "Give resumes to reviewers",
  "reviews.do": "Review resumes",
  "interviews.schedule": "Schedule interviews",
  "interviews.take": "Interview candidates",
  "calls.log": "Log screening calls",
  "pay.view": "See pay and call notes",
  "feedback.confidential": "Read confidential feedback and share it",
  "forms.edit": "Edit feedback forms",
  "templates.edit": "Edit email templates",
  "people.manage": "Add people and edit their records",
  "onboarding.manage": "Onboard new joiners and edit their forms",
  "departments.manage": "Manage departments and teams",
  "leave.view": "See everyone's leave balance",
  "leave.requests": "View everyone's leave requests",
  "leave.approve": "Approve leave requests that moved to HR",
  "leave.manage": "Change leave balances and the leave policy",
  "leave.types": "Add leave types",
  "holidays.manage": "Add, change and remove holidays",
  "ai.use": "Use Ask सारथी",
  "ai.manage": "See how often Ask सारथी is used",
};
