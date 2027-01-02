"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadJoiners, type JoinerRow, type ToStart } from "@/shared/api/onboarding";
import { formatDate, withInitials } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { can } from "@/shared/lib/access";
import { JoinersTabs } from "./joiners-tabs";
import { PracticeLabel } from "./practice";
import { StartDialog } from "./start-dialog";
import { JoinerBadge, problemText } from "./status";

const OVER = ["done", "stopped"];

/** Everybody between the accepted offer and the first day. */
export function JoinersPage() {
  const { me, openDialog } = useApp();
  const mayStart = can(me, "onboarding.create") && can(me, "people.create");
  const { value, error, reload } = useLoaded("joiners", loadJoiners);
  const begin = (person?: ToStart) => openDialog(<StartDialog applicationId={person?.application_id} name={person?.full_name} onStarted={reload} />);
  const groups = [
    { name: "In Progress", rows: value?.items.filter((row) => !OVER.includes(row.status)) ?? [] },
    { name: "Finished", rows: value?.items.filter((row) => OVER.includes(row.status)) ?? [] },
  ].filter((group) => group.rows.length);
  return (
    <>
      <PageHeader title="New Joiners" note="From the accepted offer to the first day.">
        {value?.practice ? <PracticeLabel /> : null}
        {value?.can_start && mayStart ? (
          <Button variant="primary" onClick={() => begin()}>
            <Plus className="size-4" />
            Add a New Joiner
          </Button>
        ) : null}
      </PageHeader>
      <JoinersTabs />
      {value ? (
        <>
          {value.to_start.length ? (
            <section className="jn-start pv-panel" aria-label="Accepted, onboarding not started">
              {value.to_start.map((person) => (
                <div key={person.application_id} {...withInitials(person.full_name)}>
                  <span>
                    <b>{person.full_name}</b>
                    <small>{person.job_title}, accepted the offer</small>
                  </span>
                  {value.can_start && mayStart ? (
                    <Button onClick={() => begin(person)}>Start Onboarding</Button>
                  ) : null}
                </div>
              ))}
            </section>
          ) : null}
          <div className="jn-table pv-panel">
            <table aria-label="New joiners">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col" className="c-day">Joins</th>
                  <th scope="col" className="c-form">Filled In</th>
                  <th scope="col" className="c-status">Status</th>
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.name}>
                  <tr className="jn-group">
                    <th colSpan={4} scope="rowgroup">
                      {group.name} ({group.rows.length})
                    </th>
                  </tr>
                  {group.rows.map((row) => (
                    <Row key={row.id} row={row} />
                  ))}
                </tbody>
              ))}
            </table>
            {groups.length ? null : <p className="px-5 py-10 text-center text-[14px] text-(--soft)">Nobody is joining right now.</p>}
          </div>
        </>
      ) : (
        <LoadState error={error} onRetry={reload} />
      )}
    </>
  );
}

function Row({ row }: { row: JoinerRow }) {
  const router = useRouter();
  const href = `/people/joiners/${row.id}`;
  const note = row.status === "needs_help" || row.status === "creating" ? problemText(row.problem) : "";
  return (
    <tr
      onClick={(event) => {
        if (!(event.target as Element).closest("a")) router.push(href);
      }}
    >
      <td>
        <div className="pp-who" {...withInitials(row.full_name)}>
          <span>
            <Link href={href}>{row.full_name}</Link>
            <small>{row.job_title}</small>
          </span>
        </div>
      </td>
      <td className="c-day">{row.joining_on ? formatDate(row.joining_on) : "No date yet"}</td>
      <td className="c-form">
        <span className="jn-count">
          <i aria-hidden>
            <i style={{ width: `${row.required ? (100 * row.answered) / row.required : 100}%` }} />
          </i>
          {row.answered} of {row.required}
        </span>
      </td>
      <td className="c-status" title={note || undefined}>
        <JoinerBadge joiner={row} />
        {note ? <small>{note}</small> : null}
      </td>
    </tr>
  );
}
