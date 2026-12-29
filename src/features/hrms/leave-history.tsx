"use client";

import Link from "next/link";
import { useState } from "react";
import { LoadState } from "@/shared/ui/load-state";
import { loadApprovals } from "@/shared/api/leave";
import { dayOf, formatDay } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { leaveDates, leaveDays } from "./leave-row";

const FILTERS = { all: "All", approved: "Approved", rejected: "Rejected" } as const;
type Filter = keyof typeof FILTERS;

/** Leave that has been approved or rejected, for the people who decide. */
export function LeaveHistory() {
  const [filter, setFilter] = useState<Filter>("all");
  const { value, error, reload } = useLoaded("history", async () => {
    const decided = await Promise.all([loadApprovals("approved"), loadApprovals("rejected")]);
    return decided.flat().sort((a, b) => (b.decided_at ?? "").localeCompare(a.decided_at ?? ""));
  });
  if (!value) return <LoadState error={error} onRetry={reload} />;
  const inFilter = (f: Filter) => value.filter((l) => f === "all" || l.status === f);

  return (
    <section className="pv-hist">
      <h2>Leave history</h2>
      <div className="pv-chips">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <button key={f} type="button" className={f === filter ? "on" : undefined} aria-pressed={f === filter} onClick={() => setFilter(f)}>
            {FILTERS[f]} {inFilter(f).length}
          </button>
        ))}
      </div>
      {inFilter(filter).length ? (
        <ul>
          {inFilter(filter).map((leave) => (
            <li key={leave.id}>
              <div>
                <b>
                  <Link href={`/leave/approvals/${leave.id}`}>{leave.employee_name}</Link>
                </b>
                <span>
                  {leaveDays(leave)} · {leaveDates(leave)}
                </span>
              </div>
              <div className="st">
                <em className={leave.status === "approved" ? "yes" : "no"}>{leave.status === "approved" ? "Approved" : "Rejected"}</em>
                {leave.decided_at ? <small>on {formatDay(dayOf(leave.decided_at))}</small> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-foreground/55">Nothing has been decided yet.</p>
      )}
    </section>
  );
}
