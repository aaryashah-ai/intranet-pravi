"use client";

import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { isStaff } from "@/shared/lib/access";
import { showCandidate, useOpenCandidate } from "@/shared/lib/candidate-panel";
import { cn } from "@/shared/lib/cn";
import { ago, initials, plural, toneOf } from "@/shared/lib/format";
import { candidateHref, NOT_SELECTED, stageOf, STAGES, stepLabel } from "@/shared/lib/stages";
import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { DataTable, sortRows, type Column, type SortState } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";
import { FilterMenu } from "@/shared/ui/filter-menu";
import { PageHeader } from "@/shared/ui/page-header";
import { paginate, Pagination } from "@/shared/ui/pagination";
import { SearchField } from "@/shared/ui/search-field";
import { toOptions } from "@/shared/ui/select";
import { FOCUS_RING, MUTED } from "@/shared/ui/styles";
import { StepBadge } from "./badges";
import { Holder } from "./candidate-facts";
import { CandidatePanel } from "./candidate-panel";

const PAGE_SIZE = 20;
const STAGE_OPTIONS = [...STAGES, NOT_SELECTED].map(({ id, label }) => ({ value: id, label }));
const NO_FILTERS = { job: [] as string[], department: [] as string[], stage: [] as string[], source: [] as string[] };
/** Each word may be in another field, such as "asha pune". Spaces in a phone number do not matter. */
const matches = (c: Candidate, query: string) => {
  const text = [c.name, c.email, c.phone, c.phone?.replace(/\D/g, ""), c.city, c.degree, c.masters, c.jobTitle].join(" ").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every((word) => text.includes(word));
};
const sorted = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
const passes = (chosen: string[], value: string) => !chosen.length || chosen.includes(value);

const Cell = ({ text }: { text: string | null }) => <span className="block truncate">{text || "–"}</span>;

/** The monthly email about old candidates opens this with ?stage=not-selected. */
export function CandidatesPage() {
  const stage = useSearchParams().get("stage");
  return <Candidates key={stage} stage={STAGE_OPTIONS.find(({ value }) => value === stage)?.value} />;
}

/** Finds someone in any job and at any step. It lists only the people the signed-in person may see. */
function Candidates({ stage }: { stage?: string }) {
  const { data, me } = useApp();
  const openId = useOpenCandidate();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({ ...NO_FILTERS, stage: stage ? [stage] : [] });
  const [sort, setSort] = useState<SortState | null>({ id: "applied", desc: !stage });
  const [page, setPage] = useState(1);

  const departmentOf = new Map(data.jobs.map((job) => [job.id, job.department]));
  const found = data.candidates.filter(
    (c) =>
      matches(c, query) &&
      passes(filters.job, c.jobTitle) &&
      passes(filters.department, departmentOf.get(c.jobId) ?? "") &&
      passes(filters.stage, stageOf(c.step).id) &&
      passes(filters.source, c.source),
  );
  const choose = (name: keyof typeof NO_FILTERS) => (value: string[]) => {
    setFilters((f) => ({ ...f, [name]: value }));
    setPage(1);
  };
  const menus = [
    // every version of a job has the same title
    { name: "job", label: "Job", options: toOptions(sorted(data.jobs.map((job) => job.title))) },
    { name: "department", label: "Department", options: toOptions(sorted(data.jobs.map((job) => job.department))) },
    { name: "stage", label: "Stage", options: STAGE_OPTIONS },
    { name: "source", label: "Source", options: toOptions(sorted(data.candidates.map((c) => c.source))) },
  ] as const;
  const narrowed = !!query.trim() || Object.values(filters).some((chosen) => chosen.length);

  const columns: Column<Candidate>[] = [
    {
      id: "name",
      header: "Candidate",
      minWidth: 240,
      sortValue: (c) => c.name,
      cell: (c) => (
        <span className="flex items-center gap-3 py-1.5">
          <i className="pv-av" data-tone={toneOf(c.name)} aria-hidden>
            {initials(c.name)}
          </i>
          <span className="min-w-0">
            <Link
              href={candidateHref(c)}
              onClick={(event) => {
                event.stopPropagation();
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                event.preventDefault();
                showCandidate(c.id);
              }}
              className={cn("block truncate rounded-[6px] text-[14.5px] font-semibold hover:text-(--blue)", FOCUS_RING)}
            >
              {c.name}
            </Link>
            <span className={cn("line-clamp-2 text-[13px] leading-[18px] whitespace-normal", MUTED)}>
              <Holder candidate={c} />
            </span>
          </span>
        </span>
      ),
    },
    {
      id: "job",
      header: "Job",
      width: 260,
      sortValue: (c) => c.jobTitle,
      title: (c) => c.jobTitle,
      cell: (c) => <Cell text={c.jobTitle} />,
    },
    { id: "step", header: "Step", width: 220, sortValue: (c) => stepLabel(c.step, c.round), cell: (c) => <StepBadge candidate={c} /> },
    { id: "source", header: "Source", width: 116, showFrom: "4xl", sortValue: (c) => c.source, cell: (c) => <Cell text={c.source} /> },
    { id: "city", header: "City", width: 116, showFrom: "4xl", sortValue: (c) => c.city ?? "", cell: (c) => <Cell text={c.city} /> },
    { id: "applied", header: "Applied", width: 92, sortValue: (c) => c.appliedAt, cell: (c) => <Cell text={ago(c.appliedAt)} /> },
  ];
  const view = paginate(sortRows(found, columns, sort), page, PAGE_SIZE);
  const open = data.candidates.find((c) => c.id === openId);

  return (
    <>
      <PageHeader title="Candidates" note={isStaff(me) ? "Everyone who applied, in every job." : "The people you review, approve or interview, in every job."} />
      {data.candidates.length ? (
        <>
          <div className="pv-tools flex-wrap">
            <SearchField
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPage(1);
              }}
              label="Search Candidates"
              placeholder="Name, email, phone, city or job"
              className="min-w-[200px] flex-1 sm:max-w-[300px]"
            />
            {menus.map(({ name, label, options }) => (
              <FilterMenu key={name} label={label} options={options} value={filters[name]} onChange={choose(name)} />
            ))}
            {narrowed ? (
              <button
                type="button"
                className="pv-link text-[13.5px]"
                onClick={() => {
                  setQuery("");
                  setFilters(NO_FILTERS);
                  setPage(1);
                }}
              >
                Clear All
              </button>
            ) : null}
          </div>
          <DataTable
            label="Candidates"
            columns={columns}
            rows={view.rows}
            getRowId={(c) => c.id}
            sort={sort}
            onSortChange={setSort}
            onRowClick={(c) => showCandidate(c.id)}
            activeRowId={openId}
            empty={<span className={MUTED}>No candidates match. Try fewer words or filters.</span>}
            footer={
              <>
                <span aria-live="polite">{plural(found.length, "candidate")}</span>
                {view.pages > 1 ? <Pagination page={view.page} pages={view.pages} onPageChange={setPage} /> : null}
              </>
            }
          />
        </>
      ) : (
        <EmptyState title="No Candidates Yet" note="People appear here once they apply, or when you are asked to review or interview them." />
      )}
      <AnimatePresence>{open ? <CandidatePanel candidate={open} /> : null}</AnimatePresence>
    </>
  );
}
