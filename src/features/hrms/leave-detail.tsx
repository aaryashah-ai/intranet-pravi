"use client";

import Link from "next/link";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { loadApproval, loadRequest } from "@/shared/api/leave";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { EmailAnswer, type Answer } from "./email-answer";
import { LeaveRow } from "./leave-row";

interface LeaveDetailProps {
  id: string;
  deciding?: boolean;
  /** Set when the page was opened with a button in an email. */
  answer?: Answer;
}

/** One leave request. Notifications and emails link here. */
export function LeaveDetailPage({ id, deciding = false, answer }: LeaveDetailProps) {
  const { me } = useApp();
  const { value, error, reload } = useLoaded(id, () => (deciding ? loadApproval(id) : loadRequest(id)));
  return (
    <>
      <Link href={deciding ? "/leave/approvals" : "/leave/overview"} className="pv-back">
        ← {deciding ? "All Approvals" : "My Leave"}
      </Link>
      <PageHeader title="Leave Request" note={value?.decided_by_name ? `Decided by ${value.decided_by_name}.` : ""} />
      {value ? (
        <div className="max-w-[640px]">
          {deciding && answer ? <EmailAnswer leave={value} answer={answer} onChanged={reload} /> : null}
          <Panel title={value.employee_name ?? ""}>
            <LeaveRow
              leave={value}
              actions={deciding ? "decide" : value.employee_id === me.id ? "cancel" : undefined}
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
