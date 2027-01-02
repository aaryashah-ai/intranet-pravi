"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { orElse } from "@/shared/api/client";
import { loadApproval, loadApprovals, loadRequest } from "@/shared/api/leave";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { EmailAnswer, type Answer } from "./email-answer";
import { asksToWithdraw, LeaveRow } from "./leave-row";

interface LeaveDetailProps {
  id: string;
  deciding?: boolean;
  /** Set when the page was opened with a button in an email. */
  answer?: Answer;
}

/** One leave request, under My leave or, with deciding, under My team. Notifications, emails and Ask Sarthi link here. */
export function LeaveDetailPage({ id, deciding = false, answer }: LeaveDetailProps) {
  const { me } = useApp();
  const router = useRouter();
  const { value, error, reload } = useLoaded(id, async () => {
    // a manager can read a request that someone else decides
    const leave = (deciding ? await orElse(loadApproval(id), null) : null) ?? (await loadRequest(id));
    // people who were only copied in get no reason
    const ofTeam = leave.employee_id !== me.id && leave.reason !== null;
    const open = leave.status === "pending" || asksToWithdraw(leave);
    const decides = deciding && ofTeam && open && (await loadApprovals("pending")).some((waiting) => waiting.id === id);
    return { ...leave, ofTeam, decides };
  });
  // an old link can lead to the wrong one of the two
  const misplaced = !!value && value.ofTeam !== deciding;
  useEffect(() => {
    if (misplaced) router.replace(`/leave/${deciding ? "requests" : "approvals"}/${id}`);
  }, [misplaced, deciding, id, router]);
  return (
    <>
      <Link href={deciding ? "/leave/approvals" : "/leave/overview"} className="pv-back">
        ← {deciding ? "My Team" : "My Leave"}
      </Link>
      <PageHeader title="Leave Request" note={value?.decided_by_name ? `Decided by ${value.decided_by_name}.` : ""} />
      {value && !misplaced ? (
        <div className="max-w-[640px]">
          {deciding && answer ? <EmailAnswer leave={value} answer={answer} onChanged={reload} /> : null}
          <Panel title={value.employee_name ?? ""}>
            <LeaveRow
              leave={value}
              actions={value.decides ? "decide" : value.employee_id === me.id ? "cancel" : undefined}
              onChanged={reload}
            />
          </Panel>
        </div>
      ) : (
        <LoadState error={error} onRetry={reload} />
      )}
    </>
  );
}
