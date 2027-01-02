/** The signed-in person, colleagues, accounts, departments and teams. */
import { can, roleTone, type Permission, canAny } from "../lib/access";
import type { AccountRole, AppData, Colleague, Department, Me, MeetingProvider } from "../lib/types";
import { api, everyPage, orElse } from "./client";

const BASE = "/api/v1/people";

interface MeOut {
  id: string;
  email: string;
  name: string;
  role: AccountRole;
  permissions: string[];
  /** A new company address is firstname.lastname at this. */
  company_domain: string;
  /** A new joiner. Only their onboarding forms open until HR has verified them. */
  is_joining: boolean;
}
interface ColleagueOut {
  id: string;
  user_id: string;
  name: string;
  job_title: string;
  team_id: string | null;
  team_name: string | null;
  department_name: string | null;
  manager_id: string | null;
  leads_team: boolean;
  group: "hr" | "admin" | "manager" | "employee";
}
const TONES = { hr: "hr", admin: "admin", manager: "mgr", employee: "emp" } as const;

export const loadSignedIn = () => api.get<MeOut>("/api/v1/me/");
/** Can be asked together with loadSignedIn, and is then given to loadPeople. */
export const askColleagues = () => api.get<ColleagueOut[]>(`${BASE}/colleagues/`);
/** The signed-in person with their colleagues. */
export async function loadPeople(account: MeOut, asked = askColleagues()): Promise<{ me: Me; people: Colleague[] }> {
  const colleagues = await asked;
  const people = colleagues.map((c) => ({
    id: c.id,
    userId: c.user_id,
    name: c.name,
    jobTitle: c.job_title,
    teamId: c.team_id,
    team: c.team_name,
    department: c.department_name,
    managerId: c.manager_id,
    leadsTeam: c.leads_team,
    tone: TONES[c.group],
  }));
  return {
    people,
    me: { ...account, userId: account.id, id: people.find((p) => p.userId === account.id)?.id ?? "" },
  };
}
/** Only who is signed in, to notice when that changes. */
export const loadUserId = async () => (await loadSignedIn()).id;
export const toneOfMe = (me: Me, people: Colleague[]) => people.find((p) => p.userId === me.userId)?.tone ?? roleTone(me.role);

/* ---------- my own record ---------- */
export interface PersonalDetails {
  phone: string | null;
  personal_email: string | null;
  date_of_birth: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relation: string | null;
  emergency_contact_phone: string | null;
  blood_group: string | null;
  wedding_date: string | null;
}
export type LeaveGroup = "consultant" | "support" | "intern" | "short_intern";
export interface Employee extends PersonalDetails {
  id: string;
  user_id: string;
  name: string;
  role: AccountRole;
  job_title: string;
  team_id: string | null;
  team_name: string | null;
  department_name: string | null;
  manager_id: string | null;
  meeting_provider: MeetingProvider;
  joined_on: string;
  left_on: string | null;
  /** Whether the leave policy covers them. */
  leave_group: LeaveGroup;
  /** Their personal details are not for this person, and came empty. */
  private_hidden?: boolean;
}
export const loadMyRecord = () => orElse(api.get<Employee>(`${BASE}/employees/me/`), null);
export async function saveMyRecord(details: PersonalDetails, provider?: MeetingProvider) {
  const saved = await api.patch<Employee>(`${BASE}/employees/me/`, details);
  return provider && provider !== saved.meeting_provider
    ? api.patch<Employee>(`${BASE}/employees/me/meeting-preference/`, { meeting_provider: provider })
    : saved;
}

/* ---------- choices for hiring ---------- */
interface WorkEmployee {
  id: string;
  meeting_provider: MeetingProvider;
}
const toDepartment = (d: DepartmentOut): Department => ({ id: d.id, name: d.name, headId: d.head_id, active: d.is_active });

export async function loadChoices(me: Me): Promise<Pick<AppData, "reviewers" | "interviewers" | "departments">> {
  const holders = (permission: string) => everyPage<WorkEmployee>(`${BASE}/directory/`, { permission });
  const [reviewers, interviewers, departments] = await Promise.all([
    can(me, "review_assignments.create") || can(me, "candidates.update") ? holders("reviews.do") : [],
    canAny(me, "interviews.create", "interviews.update", "candidates.update") ? holders("interviews.take") : [],
    canAny(me, "jobs.read", "departments.read", "people.read") ? loadDepartments() : [],
  ]);
  return {
    reviewers: reviewers.map((p) => p.id),
    interviewers: interviewers.map((p) => ({ id: p.id, provider: p.meeting_provider })),
    departments,
  };
}

/* ---------- administration ---------- */
export interface Account {
  id: string;
  email: string;
  name: string;
  role: AccountRole;
  is_active: boolean;
  /** A role a super admin created. The built-in role is employee then. */
  custom_role_id: string | null;
  custom_role_name: string | null;
}
/** A role a super admin created. */
export interface CustomRole {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  /** How many accounts have it. */
  people: number;
}
export interface TreePerson {
  id: string;
  user_id: string;
  name: string;
  job_title: string;
  /** The person above them in the tree. */
  under_id: string | null;
  in_team: boolean;
  level: "super_admin" | "manager" | "member";
  /** Their own manager, where that is someone else than the person above them. */
  reports_to: string | null;
}
/** One tick: what it is called, where it stands in the grid, and what it needs beside itself. */
export interface PermissionInfo {
  key: Permission;
  area: string;
  area_name: string;
  section: string;
  /** What the tick allows, in a sentence. */
  description: string;
  action: "read" | "create" | "update" | "delete";
  needs: Permission[];
  default_roles: AccountRole[];
}
export interface AccountDetail extends Account {
  permissions: string[];
}
export interface WorkDetails extends Partial<Pick<PersonalDetails, "date_of_birth" | "wedding_date" | "blood_group" | "emergency_contact_name" | "emergency_contact_relation" | "emergency_contact_phone" | "phone" | "personal_email">> {
  job_title: string;
  joined_on: string;
  left_on?: string | null;
  leave_group?: LeaveGroup;
  team_id: string | null;
  manager_id: string | null;
}
export interface Team {
  id: string;
  name: string;
  department_id: string;
  manager_id: string | null;
  parent_team_id: string | null;
  is_active: boolean;
  selectable: boolean;
}
interface DepartmentOut {
  id: string;
  name: string;
  head_id: string | null;
  is_active: boolean;
}

/** Every permission, with the roles that come with it. */
/** In the order of the grid. The old ones are only for pages opened before See, Add, Change and Remove. */
export const loadPermissions = async () =>
  (await api.get<(PermissionInfo & { is_old: boolean })[]>(`${BASE}/permissions/`)).filter((p) => !p.is_old);
export const loadRoles = () => api.get<CustomRole[]>(`${BASE}/roles/`);
export const saveRole = (id: string | null, values: Pick<CustomRole, "name" | "description" | "permissions">) =>
  id ? api.patch(`${BASE}/roles/${id}/`, values) : api.post(`${BASE}/roles/`, values);
export const saveBuiltInRole = (role: AccountRole, permissions: Permission[]) => api.patch(`${BASE}/roles/built-in/${role}/`, { permissions });
export const deleteRole = (id: string) => api.delete(`${BASE}/roles/${id}/`);
export const loadAccounts = () => everyPage<Account>(`${BASE}/users/`);
export const loadAccount = (id: string) => api.get<AccountDetail>(`${BASE}/users/${id}/`);
export const loadEmployees = () => everyPage<Employee>(`${BASE}/employees/`);
export const createAccount = (values: {
  email: string;
  name: string;
  role: AccountRole;
  custom_role_id: string | null;
  permissions: Record<string, boolean>;
  employee: WorkDetails;
  /** The application of the candidate who joined. */
  application_id: string | null;
}) => api.post<AccountDetail>(`${BASE}/users/`, values);
export const updateAccount = (id: string, values: { name?: string; role?: AccountRole; custom_role_id?: string | null; permissions?: Record<string, boolean> }) =>
  api.patch<AccountDetail>(`${BASE}/users/${id}/`, values);
export const deactivateAccount = (id: string) => api.post(`${BASE}/users/${id}/deactivate/`);
export const createEmployee = (userId: string, work: WorkDetails) => api.post(`${BASE}/employees/`, { ...work, user_id: userId });
export const updateEmployee = (id: string, work: WorkDetails) => api.patch(`${BASE}/employees/${id}/`, work);

export const loadDepartments = async () => (await everyPage<DepartmentOut>(`${BASE}/departments/`)).map(toDepartment);
export const saveDepartment = (id: string | null, values: { name: string; head_id: string | null; is_active?: boolean }) =>
  id ? api.patch(`${BASE}/departments/${id}/`, values) : api.post(`${BASE}/departments/`, values);
export const loadTeamTree = (id: string) => api.get<{ has_manager: boolean; people: TreePerson[] }>(`${BASE}/teams/${id}/tree/`);
/** The teams one is in or manages, from the person directly above oneself down. */
export const loadOwnTeams = () => api.get<{ team_id: string; team_name: string; people: TreePerson[] }[]>(`${BASE}/my-teams/`);
export const loadTeams = () => everyPage<Team>(`${BASE}/teams/`);
export const saveTeam = (
  id: string | null,
  values: { name: string; department_id: string; manager_id: string | null; parent_team_id: string | null; is_active?: boolean },
) => (id ? api.patch(`${BASE}/teams/${id}/`, values) : api.post(`${BASE}/teams/`, values));
