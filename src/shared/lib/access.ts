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
  | "departments.manage"
  | "leave.manage";

export const can = (me: Me, permission: Permission) => me.permissions.includes(permission);

/** Sees every candidate and moves them between stages. */
export const isStaff = (me: Me) => can(me, "candidates.manage");
export const isSuperAdmin = (me: Me) => me.role === "super_admin";
export const canLogCalls = (me: Me) => me.role === "hr" && can(me, "calls.log");
export const usesRecruitment = (me: Me) =>
  (["jobs.manage", "candidates.manage", "reviews.do", "interviews.take"] as const).some((p) => can(me, p));
export const usesPeople = (me: Me) => can(me, "people.manage") || can(me, "departments.manage");

/** HR and admins run every account except those of super admins. The backend checks this too. */
const runsPeople = (me: Me) => isSuperAdmin(me) || me.role === "admin" || me.role === "hr";
/** Whether this person may open and change accounts with this role, or give the role to someone. */
export const mayManageRole = (me: Me, role: AccountRole) =>
  isSuperAdmin(me) || (role !== "super_admin" && (runsPeople(me) || role !== "admin"));
/** HR and admins give any permission. Others only the ones they have themselves. */
export const mayGive = (me: Me, permission: Permission) => runsPeople(me) || can(me, permission);

export const ROLE_NAMES: Record<AccountRole, string> = {
  employee: "Employee",
  hr: "HR",
  admin: "Admin",
  super_admin: "Super admin",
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
  { title: "HRMS", note: "Everyone can ask for leave. This is for running it.", powers: ["leave.manage"] },
  { title: "General", note: "Accounts, departments and teams.", powers: ["people.manage", "departments.manage"] },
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
  "departments.manage": "Manage departments and teams",
  "leave.manage": "Manage leave, holidays and corrections",
};
