import { LayoutDashboard, ListChecks, ShieldCheck, Sparkles, UserPlus, UserSearch, Users } from "lucide-react";
import type { ComponentType } from "react";
import { BriefcaseIcon, CalendarIcon, HomeIcon, TreeIcon } from "@/shared/ui/icons";
import { can, isSuperAdmin, seesBalances, usesPeople, usesRecruitment, canAny } from "./access";
import type { AppData, Me } from "./types";

export interface NavItem {
  label: string;
  /** For the phone tab bar, when the label is too long there. */
  short?: string;
  href: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  /** Other pages that light up this link. */
  alsoOn?: string[];
}

export type Area = "home" | "recruitment" | "leave" | "people" | "settings";
const AREAS = ["recruitment", "leave", "people", "settings"] as const;

export function areaOf(pathname: string): Area {
  const first = pathname.split("/")[1];
  return AREAS.find((area) => area === first) ?? "home";
}

export const HOME_ITEM: NavItem = { label: "Main Menu", href: "/", icon: HomeIcon };

/** What each portal is called. */
export const PORTAL_NAMES = { recruitment: "ATS", leave: "HRMS", people: "IAM Permissions" } as const;

/* ---------- leave ---------- */
export type LeaveView = "overview" | "approvals";
export const leaveHref = (view: LeaveView) => `/leave/${view}`;

/** People who have someone reporting to them or a team to manage, and those who see or decide everyone's leave. */
export const seesTeamLeave = (me: Me, people: AppData["people"]) =>
  can(me, "leave_requests.read") || (!!me.id && people.some((p) => p.managerId === me.id || (p.id === me.id && p.leadsTeam)));

/** Everyone in a team, and whoever manages one, sees its structure under My team. */
export const hasTeam = (me: Me, people: AppData["people"]) => !!me.id && people.some((p) => p.id === me.id && (p.teamId || p.leadsTeam));

const CONFIG = "/leave/config";
/** The list of holidays, which is also the first section of the leave settings. */
export const HOLIDAYS = CONFIG;
/** Who changes something in the leave settings. Everyone else only reads the holidays and the leave policy. */
export const runsLeave = (me: Me) => canAny(me, "holidays.create", "holidays.update", "holidays.delete") || seesBalances(me);
/** The sections of the leave settings this person may open, the first one at the address of the page itself. */
export const configSections = (me: Me) => [
  { id: "holidays", label: "Holidays", href: CONFIG },
  { id: "policy", label: "Leave Policy", href: `${CONFIG}/policy` },
  ...(seesBalances(me) ? [{ id: "balances", label: "Balances", href: `${CONFIG}/balances` }] : []),
];

function leaveItems(me: Me, people: AppData["people"]): NavItem[] {
  return [
    { label: "Dashboard", href: "/leave/dashboard", icon: LayoutDashboard },
    { label: "My Leave", href: leaveHref("overview"), icon: CalendarIcon, alsoOn: ["/leave/requests"] },
    ...(seesTeamLeave(me, people) || hasTeam(me, people) ? [{ label: "My Team", href: leaveHref("approvals"), icon: Users }] : []),
    // whoever runs leave has it behind the gear
    ...(runsLeave(me) ? [] : [{ label: "Holidays and Policy", short: "Holidays", href: CONFIG, icon: Sparkles }]),
  ];
}

/* ---------- recruitment ---------- */

/** Jobs and to-do, side by side. */
export const ATS_HOME = "/recruitment";

/** Settings that apply to every job, for the people who may change them. */
export const recruitmentSettings = (me: Me) => [
  ...(isSuperAdmin(me) ? [{ label: "Hiring Settings", href: "/recruitment/settings" }] : []),
  ...(can(me, "feedback_forms.read") || isSuperAdmin(me) ? [{ label: "Standard Feedback Form", href: "/recruitment/feedback-forms" }] : []),
  ...(can(me, "email_templates.read") ? [{ label: "Email Templates", href: "/recruitment/templates" }] : []),
];

/** Only what does not belong to one job. Calls, interviews and requests are inside each job, and Candidates finds someone in any of them. */
function recruitmentItems(): NavItem[] {
  return [
    { label: "Overview", href: ATS_HOME, icon: ListChecks },
    { label: "Jobs", href: "/recruitment/jobs", icon: BriefcaseIcon, alsoOn: ["/recruitment/applications", "/recruitment/interviews"] },
    { label: "Candidates", href: "/recruitment/candidates", icon: UserSearch },
  ];
}

/* ---------- people ---------- */
const peopleItems = (me: Me): NavItem[] => [
  ...(can(me, "people.read") ? [{ label: "People", href: "/people", icon: Users }] : []),
  ...(isSuperAdmin(me) ? [{ label: "Roles", href: "/people/roles", icon: ShieldCheck }] : []),
  ...(canAny(me, "onboarding.read", "onboarding_forms.read")
    ? [{ label: "New Joiners", href: can(me, "onboarding.read") ? "/people/joiners" : "/people/joiners/forms", icon: UserPlus }] : []),
  ...(can(me, "departments.read") ? [{ label: "Teams", href: "/people/teams", icon: TreeIcon }] : []),
];

/* ---------- the gear beside the bell ---------- */
export function settingsPages(pathname: string, me: Me): { label: string; href: string }[] {
  const [, area, list, jobId] = pathname.split("/");
  if (area === "recruitment") {
    const isJob = list === "jobs" && !!jobId && can(me, "feedback_forms.update");
    return [...(isJob ? [{ label: "Feedback Forms for This Job", href: `/recruitment/jobs/${jobId}/settings` }] : []), ...recruitmentSettings(me)];
  }
  if (area === "leave" && runsLeave(me)) return [{ label: "Leave Settings", href: CONFIG }];
  return [];
}

/** Links for the top bar and the phone tab bar. */
export function navItems(area: Area, me: Me, people: AppData["people"]): NavItem[] {
  if (area === "recruitment") return recruitmentItems();
  if (area === "people") return peopleItems(me);
  if (area === "leave") return leaveItems(me, people);
  // the profile belongs to no portal, so it only links back home
  if (area === "settings") return [];
  return [
    ...(usesRecruitment(me) ? [{ label: PORTAL_NAMES.recruitment, href: ATS_HOME, icon: BriefcaseIcon }] : []),
    { label: PORTAL_NAMES.leave, href: "/leave/dashboard", icon: CalendarIcon },
    ...(usesPeople(me) ? [{ label: PORTAL_NAMES.people, href: peopleItems(me)[0].href, icon: Users }] : []),
  ];
}

/** Lights up a link on its own page and on the pages under it. */
export const isCurrent = (item: NavItem, pathname: string) =>
  pathname === item.href ||
  !!item.alsoOn?.some((page) => pathname === page || pathname.startsWith(`${page}/`)) ||
  (!["/", "/people", ATS_HOME].includes(item.href) && pathname.startsWith(`${item.href}/`));

/** Pages with the same key keep their place and do not animate in again, e.g. the steps of one job. */
export function pageKeyOf(pathname: string) {
  const parts = pathname.split("/");
  if (areaOf(pathname) === "leave") return "leave";
  return parts[2] === "jobs" && parts[3] ? `job-${parts[3]}` : pathname;
}
