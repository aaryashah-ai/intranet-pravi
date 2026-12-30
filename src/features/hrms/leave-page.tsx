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
  loadApproval,
  loadApprovals,
  loadBalance,
  loadEveryone,
  loadMine,
  loadPolicy,
  type Balance as LeaveBalance,
  type Leave,
} from "@/shared/api/leave";
import { eachOf } from "@/shared/api/client";
import { cn } from "@/shared/lib/cn";
import { formatNumber, today } from "@/shared/lib/format";
import { monthOf } from "@/shared/lib/month";
import { leaveHref, leaveLabel, leavePages, type LeaveView } from "@/shared/lib/navigation";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { BalancesView } from "./balances-view";
import { HolidaysView } from "./holidays-view";
import { LeaveCalendar, useMonthFeed } from "./leave-calendar";
import { LeaveDialog } from "./leave-dialog";
import { LeaveHistory } from "./leave-history";
import { LeavePanel, stampOf } from "./leave-panel";
import { TeamLeave } from "./team-leave";

/** One of the two leave pages, "My leave" and "My team", with its views as tabs. */
export function LeavePage({ view }: { view: string }) {
  const { data, me, openDialog } = useApp();
  const router = useRouter();
  const { mine: mineViews, team } = leavePages(me, data.people);
  const isTeam = team.includes(view as LeaveView);
  const allowed = isTeam || mineViews.includes(view as LeaveView);
  useEffect(() => {
    if (!allowed) router.replace(leaveHref("overview"));
  }, [allowed, router]);

  const { value, error, reload } = useLoaded(isTeam ? "team" : "mine", async () => {
    const [policy, balance, mine, toApprove] = await Promise.all([
      loadPolicy(),
      me.id ? loadBalance() : null,
      me.id ? loadMine() : [],
      isTeam ? loadApprovals("pending") : [],
    ]);
    // the list has no reasons, and the approver needs them
    return { policy, balance, mine, toApprove: await eachOf(toApprove, (leave) => loadApproval(leave.id)) };
  });
  if (!allowed) return null;

  const days = value?.policy.escalate_after_days ?? 2;
  const tabs = isTeam ? team : mineViews;
  return (
    <>
      <PageHeader
        title={isTeam ? "My team" : "My leave"}
        note={`${isTeam ? "Approve or reject" : "Your manager approves"}. Without an answer in ${days} working days it moves to HR.`}
      >
        {me.id && !isTeam ? (
          <Button variant="primary" onClick={() => openDialog(<LeaveDialog onSaved={reload} />)}>
            Apply for leave
          </Button>
        ) : null}
      </PageHeader>
      {tabs.length > 1 ? (
        <nav aria-label="My team" className="pv-sub mt-0!">
          {tabs.map((id) => (
            <Link key={id} href={leaveHref(id)} scroll={false} aria-current={id === view ? "page" : undefined}>
              {leaveLabel(id)}
              {id === "approvals" && value?.toApprove.length ? <em>{value.toApprove.length}</em> : null}
            </Link>
          ))}
        </nav>
      ) : null}
      {view === "history" ? (
        <LeaveHistory />
      ) : view === "holidays" ? (
        <HolidaysView />
      ) : view === "balances" ? (
        <BalancesView />
      ) : view === "everyone" ? (
        <Everyone />
      ) : !value ? (
        <LoadState error={error} onRetry={reload} />
      ) : view === "approvals" ? (
        <TeamLeave toApprove={value.toApprove} reload={reload} />
      ) : (
        <Overview balance={value.balance} mine={value.mine} reload={reload} />
      )}
    </>
  );
}

const BESIDE = "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_330px]";

interface OverviewProps {
  balance: LeaveBalance | null;
  mine: Leave[];
  reload: () => Promise<void>;
}

/** Own balance, and the calendar with leave and holidays next to one's requests. */
function Overview({ balance, mine, reload }: OverviewProps) {
  const { me } = useApp();
  const [month, setMonth] = useState(() => monthOf(today()));
  const { value: feed, error } = useMonthFeed(month, stampOf(mine));
  return (
    <>
      {balance ? <Balance tiles={balanceTiles(balance)} /> : null}
      {me.id ? null : <NoRecord />}
      <div className={me.id ? BESIDE : undefined}>
        <LeaveCalendar month={month} onMonth={setMonth} feed={feed} error={error} />
        {me.id ? (
          <LeavePanel title="My requests" leaves={mine} actions="cancel" reload={reload} empty="You have not asked for leave yet." />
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

function Everyone() {
  const { value, error, reload } = useLoaded("everyone", loadEveryone);
  if (!value) return <LoadState error={error} onRetry={reload} />;
  return (
    <div className="max-w-[640px]">
      <LeavePanel title="Everyone's requests" leaves={value} reload={reload} empty="No one has asked for leave." />
    </div>
  );
}

/** Days that wait for an answer are already taken off. They come back when leave is rejected or withdrawn. */
export const balanceTiles = (balance: LeaveBalance): [label: string, value: string][] => [
  ["Leave days left", balance.remaining_after_pending],
  ["Waiting for approval", balance.pending_days],
  ["Taken", balance.total_taken],
];

/** Three numbers side by side. */
export function Balance({ tiles }: { tiles: [label: string, value: string][] }) {
  return (
    <div className={cn(CARD, "mb-8 grid grid-cols-3 divide-x divide-foreground/[0.07] bg-white")}>
      {tiles.map(([label, value]) => (
        <div key={label} className="px-4 py-4">
          <p className="text-[28px] leading-8 font-semibold tabular-nums">{formatNumber(value)}</p>
          <p className={cn("text-[13px]", MUTED)}>{label}</p>
        </div>
      ))}
    </div>
  );
}
