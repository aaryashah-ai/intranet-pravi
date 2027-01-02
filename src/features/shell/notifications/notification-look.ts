import { Briefcase, CalendarClock, CalendarDays, Check, Undo2, UserRoundCheck, X, type LucideIcon } from "lucide-react";
import type { NotificationItem } from "@/shared/lib/types";

interface Look {
  icon: LucideIcon;
  /** The colour in notifications.css. */
  tone: "wait" | "ok" | "no" | "off" | "plain";
  /** What a click does. */
  opens: string;
}

const ASKS: Look = { icon: CalendarClock, tone: "wait", opens: "Review request" };
const YES: Look = { icon: Check, tone: "ok", opens: "See leave" };
const NO: Look = { icon: X, tone: "no", opens: "See leave" };
const ENDED: Look = { icon: Undo2, tone: "off", opens: "See leave" };

/** What happened to leave, as apps/hrms/services/notifications.py in the backend names it. */
const LEAVE: Record<string, Look> = {
  submitted: ASKS,
  reassigned: ASKS,
  escalated: ASKS,
  withdrawal_requested: ASKS,
  withdrawal_reassigned: ASKS,
  withdrawal_escalated: ASKS,
  approved: YES,
  credited: YES,
  rejected: NO,
  withdrawal_rejected: NO,
  cancelled: ENDED,
  withdrawal_approved: ENDED,
};

export function lookOf({ kind, tab, href }: NotificationItem): Look {
  if (href.startsWith("/people/joiners/")) return { icon: UserRoundCheck, tone: "plain", opens: "Open new joiner" };
  if (href.startsWith("/recruitment/candidates")) return { icon: Briefcase, tone: "plain", opens: "Open list" };
  if (tab === "ATS") return { icon: Briefcase, tone: "plain", opens: "Open candidate" };
  const look = LEAVE[kind.replace(/^leave\./, "").replace(/_cc$/, "")];
  if (!look) return { icon: CalendarDays, tone: "plain", opens: "Open" };
  // people who were only told, and the applicant, have nothing to review
  return look === ASKS && !href.startsWith("/leave/approvals/") ? { ...look, opens: "See leave" } : look;
}
