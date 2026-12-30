"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { CARD, MUTED } from "@/shared/ui/styles";
import { usesPeople } from "@/shared/lib/access";
import {
  loadApprover,
  loadApproval,
  loadApprovals,
  loadBalance,
  loadMine,
  loadPolicy,
  type Balance as LeaveBalance,
  type Leave,
} from "@/shared/api/leave";
import { eachOf } from "@/shared/api/client";
import { cn } from "@/shared/lib/cn";
import { formatNumber, plural, today } from "@/shared/lib/format";
import { monthOf } from "@/shared/lib/month";
import { hasTeam, seesTeamLeave, leaveHref } from "@/shared/lib/navigation";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { OwnTeams } from "@/features/people/own-teams";
import { LeaveCalendar, useMonthFeed } from "./leave-calendar";
import { LeaveDialog } from "./leave-dialog";
import { LeavePanel, stampOf } from "./leave-panel";
import { TeamLeave } from "./team-leave";

/** "My leave", or "My team": the leave of the team for the people who decide, and only its structure for everyone else. */
export function LeavePage({ view }: { view: string }) {
  const { data, me, openDialog } = useApp();
  const router = useRouter();
  const isTeam = view === "approvals";
  const decides = isTeam && seesTeamLeave(me, data.people);
  const allowed = isTeam ? decides || hasTeam(me, data.people) : view === "overview";
  useEffect(() => {
    if (!allowed) router.replace(leaveHref("overview"));
  }, [allowed, router]);

  const { value, error, reload } = useLoaded(isTeam ? "team" : "mine", async () => {
    const [policy, balance, mine, toApprove, approver] = await Promise.all([
      loadPolicy(),
      me.id && !isTeam ? loadBalance() : null,
      me.id && !isTeam ? loadMine() : [],
      decides ? loadApprovals("pending") : [],
      // the page also works while there is nobody who can approve
      me.id && !isTeam ? loadApprover().catch(() => null) : null,
    ]);
    // the list has no reasons, and the approver needs them
    return { policy, balance, mine, approver, toApprove: await eachOf(toApprove, (leave) => loadApproval(leave.id)) };
  });
  if (!allowed) return null;

  const later = `Without an answer in ${value?.policy.escalate_after_days ?? 2} working days it moves to HR.`;
  const approver = value?.approver;
  const note = isTeam
    ? decides ? `Approve or reject. ${later}` : ""
    : approver && !approver.employee_id
      ? "Your leave needs no approval. It comes off your balance as soon as you add it."
      : approver?.with_hr
      ? `${approver.name} from HR approves your leave.`
      : `${approver?.name ?? "Your manager"} approves your leave. ${later}`;
  return (
    <>
      <PageHeader
        title={isTeam ? "My team" : "My leave"}
        note={note}
      >
        {me.id && !isTeam ? (
          <Button variant="primary" onClick={() => openDialog(<LeaveDialog onSaved={reload} />)}>
            {approver && !approver.employee_id ? "Add leave" : "Apply for leave"}
          </Button>
        ) : null}
      </PageHeader>
      {!value ? (
        <LoadState error={error} onRetry={reload} />
      ) : isTeam && !decides ? (
        <OwnTeams />
      ) : isTeam ? (
        <TeamLeave toApprove={value.toApprove} reload={reload} />
      ) : (
        <Overview balance={value.balance} mine={value.mine} reload={reload} />
      )}
    </>
  );
}

interface OverviewProps {
  balance: LeaveBalance | null;
  mine: Leave[];
  reload: () => Promise<void>;
}

/** The calendar with leave and holidays, next to one's balance and requests. */
function Overview({ balance, mine, reload }: OverviewProps) {
  const { me } = useApp();
  const [month, setMonth] = useState(() => monthOf(today()));
  const { value: feed, error } = useMonthFeed(month, stampOf(mine));
  return (
    <>
      {me.id ? null : <NoRecord />}
      <div className={cn("leave-fill", !me.id && "alone")}>
        <LeaveCalendar month={month} onMonth={setMonth} feed={feed} error={error} />
        {me.id ? (
          <div className="leave-side">
            {balance ? <Balance balance={balance} /> : null}
            <LeavePanel title="My requests" leaves={mine} actions="cancel" reload={reload} empty="You have not asked for leave yet." />
          </div>
        ) : null}
      </div>
    </>
  );
}

function NoRecord() {
  const { me } = useApp();
  return (
    <p className="mb-8 rounded-[14px] border border-dashed border-foreground/15 px-5 py-4 text-[14px]">
      Your account has no employee record, so you cannot ask for leave.{" "}
      {usesPeople(me) ? (
        <Link href="/people" className="pv-link">
          Add it under IAM Permissions
        </Link>
      ) : (
        "Ask HR to add it."
      )}
    </p>
  );
}

/** Days that wait for an answer are already taken off. They come back when leave is rejected or withdrawn. */
export const balanceTiles = (balance: LeaveBalance): [label: string, value: string][] =>
  balance.leave_is_active
    ? [
        ["Leaves left", balance.remaining_after_pending],
        ["Pending", balance.pending_days],
        ["Taken", balance.total_taken],
      ]
    : balance.types.slice(0, 3).map((type) => [`${type.name} left`, type.remaining_after_pending]);

/** Three numbers side by side for ordinary leave. The other types and unpaid days have a line each below them. */
export function Balance({ balance }: { balance: LeaveBalance }) {
  const unpaid = (days: string) => (Number(days) ? `${plural(Number(days), "day")} unpaid` : "");
  const lines = [
    ...balance.types.map((type) => [
      type.name,
      [
        `${formatNumber(type.remaining_after_pending)} left`,
        Number(type.pending_days) ? `${formatNumber(type.pending_days)} pending` : "",
        Number(type.total_taken) ? `${formatNumber(type.total_taken)} taken` : "",
        unpaid(type.unpaid_days),
      ]
        .filter(Boolean)
        .join(" · "),
    ]),
    ...(Number(balance.unpaid_days) ? [["Leave without pay", unpaid(balance.unpaid_days)]] : []),
  ];
  return (
    <div className={cn(CARD, "bal bg-white")}>
      {balance.leave_is_active ? (
        <div className="grid grid-cols-3 divide-x divide-foreground/[0.07]">
          {balanceTiles(balance).map(([label, value]) => (
            <div key={label} className="px-4 py-3">
              <p className="text-[26px] leading-8 font-semibold tabular-nums">{formatNumber(value)}</p>
              <p className={cn("text-[13px] leading-[1.35]", MUTED)}>{label}</p>
            </div>
          ))}
        </div>
      ) : lines.length ? null : (
        <p className={cn("px-4 py-3 text-[13.5px]", MUTED)}>There are no leave types at the moment.</p>
      )}
      {lines.length ? (
        <ul>
          {lines.map(([name, text]) => (
            <li key={name}>
              <span>{name}</span>
              <b>{text}</b>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
