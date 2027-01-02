"use client";

import { ArrowRight, Cake, CalendarPlus, Heart, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadOwnTeams } from "@/shared/api/people";
import { loadApprovals, loadBalance, loadCalendar, loadCelebrations, loadHolidays, type Celebration } from "@/shared/api/leave";
import { isSuperAdmin, canAny } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { addDays, formatNumber, today } from "@/shared/lib/format";
import { longDay, shortDay } from "@/shared/lib/month";
import { hasTeam, HOLIDAYS, seesTeamLeave, leaveHref } from "@/shared/lib/navigation";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { CARD, FOCUS_RING, MUTED } from "@/shared/ui/styles";
import { PendingDocuments } from "@/features/onboarding/staff-documents";
import { LeaveDialog } from "./leave-dialog";
import { balanceTiles } from "./leave-page";
import { SPECIAL_DAYS } from "./leave-row";

/** How many days ahead holidays are shown, the same as for birthdays. */
const AHEAD = 30;

interface Message {
  id: string;
  day: string;
  text: string;
  icon: LucideIcon;
  kind: "birthday" | "anniversary" | "holiday";
}

/** The first page of HRMS: what is coming up, the things people come here to do, and one's leave beside the team's. */
export function DashboardPage() {
  const { data, me, openDialog } = useApp();
  const router = useRouter();
  const decides = seesTeamLeave(me, data.people);
  // everyone else only sees who is in their team
  const looks = !decides && hasTeam(me, data.people);
  const { value, error, reload } = useLoaded("dashboard", async () => {
    const [balance, celebrations, holidays, waiting, team, own] = await Promise.all([
      me.id ? loadBalance() : null,
      loadCelebrations(),
      loadHolidays(today(), addDays(today(), AHEAD)),
      decides ? loadApprovals("pending") : [],
      decides ? loadCalendar(today(), today()) : null,
      looks ? loadOwnTeams() : [],
    ]);
    const others = (row: { employee_id: string }) => row.employee_id !== me.id;
    const away = new Set(
      [...(team?.leaves.filter((l) => l.status === "approved" && !l.working) ?? []), ...(team?.birthdays.filter((b) => b.on_leave) ?? [])].filter(others).map((l) => l.employee_id),
    );
    return { balance, celebrations, holidays, waiting: waiting.length, members: team?.people.filter(others).length ?? 0, away: away.size, inTeams: new Set(own.flatMap((t) => t.people.map((p) => p.id))).size };
  });

  const messages: Message[] | undefined = value && [
    ...value.celebrations.map((c) => ({
      id: `${c.employee_id} ${c.leave_type}`,
      day: c.day,
      text: aboutCelebration(c, me.id),
      icon: c.leave_type === "birthday" ? Cake : Heart,
      kind: c.leave_type,
    })),
    ...value.holidays.map((h) => ({ id: h.id, day: h.day, text: `${h.name} (holiday)`, icon: Sparkles, kind: "holiday" as const })),
  ].sort((a, b) => a.day.localeCompare(b.day));

  return (
    <>
      <PageHeader title={`Hello, ${me.name.split(" ")[0]}`} note={longDay(today())} />
      <PendingDocuments />
      {!value || !messages ? (
        <LoadState error={error} onRetry={reload} />
      ) : (
        <>
          <Panel title="Coming Up">
            {messages.length ? (
              <ul className="hd-news">
                {messages.map(({ id, day, text, icon: Icon, kind }) => (
                  <li key={id} data-kind={kind} className={cn(day === today() && "now")}>
                    <i aria-hidden="true">
                      <Icon />
                    </i>
                    <span>{text}</span>
                    <small>{whenIs(day)}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn("px-5 py-4 text-[14px]", MUTED)}>No birthdays, anniversaries or holidays in the next {AHEAD} days.</p>
            )}
          </Panel>
          <div className="my-7 flex flex-wrap gap-3">
            {value.balance ? (
              <Button variant="primary" onClick={() => openDialog(<LeaveDialog onSaved={reload} />)}>
                <CalendarPlus className="size-4" />
                {isSuperAdmin(me) ? "Add Leave" : "Apply for Leave"}
              </Button>
            ) : null}
            {decides && value.members ? (
              <Button onClick={() => router.push(leaveHref("approvals"))}>
                Review Requests{value.waiting ? ` (${value.waiting})` : ""}
              </Button>
            ) : null}
            {canAny(me, "holidays.create", "holidays.update", "holidays.delete") ? <Button onClick={() => router.push(HOLIDAYS)}>Manage Holidays</Button> : null}
          </div>
          <div className="grid items-start gap-6 md:grid-cols-2">
            {value.balance ? <Metrics title="My Leave" href={leaveHref("overview")} tiles={balanceTiles(value.balance)} /> : null}
            {decides ? (
              <Metrics
                title="My Team"
                href={leaveHref("approvals")}
                tiles={[
                  ["Team Members", String(value.members)],
                  ["Away Today", String(value.away)],
                  ["Pending Approvals", String(value.waiting)],
                ]}
              />
            ) : looks ? (
              <Metrics title="My Team" href={leaveHref("approvals")} tiles={[["People in your team", String(value.inTeams)]]} />
            ) : null}
          </div>
        </>
      )}
    </>
  );
}

/** Three numbers that open the page they come from. */
function Metrics({ title, href, tiles }: { title: string; href: string; tiles: [label: string, value: string][] }) {
  return (
    <Link href={href} className={cn(CARD, "hd-metrics", FOCUS_RING)}>
      <h2>{title}</h2>
      <ArrowRight aria-hidden="true" />
      {tiles.length ? null : <p className={cn("mt-4 text-[14px]", MUTED)}>There are no leave types at the moment.</p>}
      <dl>
        {tiles.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
    </Link>
  );
}

function aboutCelebration({ employee_id, employee_name, leave_type, day }: Celebration, myId: string) {
  const name = SPECIAL_DAYS[leave_type].toLowerCase();
  if (employee_id !== myId) return `${employee_name}'s ${name}`;
  return day === today() ? `Happy ${name}!` : `Your ${name}`;
}

const whenIs = (day: string) => (day === today() ? "Today" : day === addDays(today(), 1) ? "Tomorrow" : shortDay(day));
