"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { loadPastReview, PAST_REVIEW_PAGE, type PastReview } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { dayOf, formatDate, initials, plural, toneOf } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Pagination } from "@/shared/ui/pagination";
import { FOCUS_RING } from "@/shared/ui/styles";

const hrefOf = (person: PastReview) => `/recruitment/applications/${person.applicationId}`;

const COLUMNS: Column<PastReview>[] = [
  {
    id: "name",
    header: "Candidate",
    minWidth: 200,
    cell: (person) => (
      <span className="flex items-center gap-3 py-1.5">
        <i className="pv-av" data-tone={toneOf(person.name)} aria-hidden>
          {initials(person.name)}
        </i>
        {person.applicationId ? (
          <Link
            href={hrefOf(person)}
            onClick={(event) => event.stopPropagation()}
            className={cn("block min-w-0 truncate rounded-[6px] text-[14.5px] font-semibold hover:text-(--blue)", FOCUS_RING)}
          >
            {person.name}
          </Link>
        ) : (
          <span className="block min-w-0 truncate text-[14.5px] font-semibold">{person.name}</span>
        )}
      </span>
    ),
  },
  { id: "review", header: "Review Date", width: 130, cell: (person) => formatDate(person.reviewOn) },
  { id: "applied", header: "Last Applied", width: 130, cell: (person) => (person.appliedAt ? formatDate(dayOf(person.appliedAt)) : "–") },
  { id: "applications", header: "Applications", width: 120, showFrom: "2xl", cell: (person) => person.applications },
];

/** People whose details were kept until their review date. It only shows them: nothing is removed from here. */
export function PastReviewPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const { value, error, reload } = useLoaded(`past-review-${page}`, () => loadPastReview(page));
  const pages = Math.max(1, Math.ceil((value?.total ?? 0) / PAST_REVIEW_PAGE));
  return (
    <>
      <PageHeader
        title="Past Review Date"
        note="Candidates whose details have been kept until their review date, and who are no longer being considered. Oldest first. Nothing is deleted from this page."
      />
      {!value ? (
        <LoadState error={error} onRetry={reload} />
      ) : value.total ? (
        <DataTable
          label="Candidates past their review date"
          columns={COLUMNS}
          rows={value.people}
          getRowId={(person) => person.id}
          sort={null}
          onSortChange={() => {}}
          onRowClick={(person) => person.applicationId && router.push(hrefOf(person))}
          empty="Nobody is left on this page."
          footer={
            <>
              <span aria-live="polite">{plural(value.total, "candidate")}</span>
              {pages > 1 ? <Pagination page={page} pages={pages} onPageChange={setPage} /> : null}
            </>
          }
        />
      ) : (
        <EmptyState title="Nobody Is Past Their Review Date" note="HR gets an email on the first of the month when there is someone to review." />
      )}
    </>
  );
}
