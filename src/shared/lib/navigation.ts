import { ListChecks, Settings2, Users } from "lucide-react";
import type { ComponentType } from "react";
import { BriefcaseIcon, CalendarIcon, HomeIcon, TreeIcon } from "@/shared/ui/icons";
import { can, isSuperAdmin, usesPeople, usesRecruitment } from "./access";
import type { AppData, Me } from "./types";

export interface NavItem {
  label: string;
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

export const HOME_ITEM: NavItem = { label: "Home", href: "/", icon: HomeIcon };

/** What each portal is called. */
export const PORTAL_NAMES = { recruitment: "ATS", leave: "HRMS", people: "IAM Permissions" } as const;

/* ---------- leave ---------- */
const LEAVE_LABELS = {
  overview: "My leave",
  holidays: "Holidays",
  approvals: "Team leave",
  history: "History",
  everyone: "Everyone",
  balances: "Balances",
};
export type LeaveView = keyof typeof LEAVE_LABELS;
export const leaveHref = (view: LeaveView) => `/leave/${view}`;
export const leaveLabel = (view: LeaveView) => LEAVE_LABELS[view];

/** People who have someone reporting to them, a team to manage, or leave to manage. */
export const approvesLeave = (me: Me, people: AppData["people"]) =>
  can(me, "leave.manage") || (!!me.id && people.some((p) => p.managerId === me.id || (p.id === me.id && p.leadsTeam)));

/** The views are tabs inside two pages, so the menu stays short. */
const MY_LEAVE: LeaveView[] = ["overview"];
export function leavePages(me: Me, people: AppData["people"]): { mine: LeaveView[]; team: LeaveView[] } {
  if (!approvesLeave(me, people)) return { mine: MY_LEAVE, team: [] };
  // "history" is hidden for now. Past leave is in the team calendar
  return { mine: MY_LEAVE, team: ["approvals", ...(can(me, "leave.manage") ? (["everyone", "balances", "holidays"] as const) : [])] };
}

function leaveItems(me: Me, people: AppData["people"]): NavItem[] {
  const { mine, team } = leavePages(me, people);
  return [
    { label: "My leave", href: leaveHref("overview"), icon: CalendarIcon, alsoOn: [...mine.map(leaveHref), "/leave/requests"] },
    ...(team.length ? [{ label: "My team", href: leaveHref("approvals"), icon: Users, alsoOn: team.map(leaveHref) }] : []),
  ];
}

/* ---------- recruitment ---------- */

/** Jobs and to-do, side by side. */
export const ATS_HOME = "/recruitment";

/** Settings that apply to every job, for the people who may change them. */
export const recruitmentSettings = (me: Me) => [
  ...(isSuperAdmin(me) ? [{ label: "Hiring and leave", href: "/recruitment/settings" }] : []),
  ...(can(me, "forms.edit") || isSuperAdmin(me) ? [{ label: "Feedback forms", href: "/recruitment/feedback-forms" }] : []),
  ...(can(me, "templates.edit") ? [{ label: "Email templates", href: "/recruitment/templates" }] : []),
];

/** Only what does not belong to one job. Candidates, calls, interviews and requests are inside each job. */
function recruitmentItems(me: Me): NavItem[] {
  const items: NavItem[] = [
    { label: "Overview", href: ATS_HOME, icon: ListChecks },
    { label: "Jobs", href: "/recruitment/jobs", icon: BriefcaseIcon, alsoOn: ["/recruitment/applications", "/recruitment/interviews"] },
  ];
  const settings = recruitmentSettings(me).map((page) => page.href);
  if (settings.length) items.push({ label: "Settings", href: settings[0], icon: Settings2, alsoOn: settings });
  return items;
}

/* ---------- people ---------- */
const peopleItems = (me: Me): NavItem[] => [
  ...(can(me, "people.manage") ? [{ label: "People", href: "/people", icon: Users }] : []),
  ...(can(me, "departments.manage") ? [{ label: "Teams", href: "/people/teams", icon: TreeIcon }] : []),
];

/** Links for the top bar and the phone tab bar. */
export function navItems(area: Area, me: Me, people: AppData["people"]): NavItem[] {
  if (area === "recruitment") return recruitmentItems(me);
  if (area === "people") return peopleItems(me);
  if (area === "leave") return leaveItems(me, people);
  // the profile belongs to no portal, so it only links back home
  if (area === "settings") return [];
  return [
    ...(usesRecruitment(me) ? [{ label: PORTAL_NAMES.recruitment, href: ATS_HOME, icon: BriefcaseIcon }] : []),
    { label: PORTAL_NAMES.leave, href: "/leave/overview", icon: CalendarIcon },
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
