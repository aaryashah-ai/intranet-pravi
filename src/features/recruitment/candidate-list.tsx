"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { DataTable, sortRows, type Column, type SortState } from "@/shared/ui/data-table";
import { FilterMenu } from "@/shared/ui/filter-menu";
import { paginate, Pagination } from "@/shared/ui/pagination";
import { SearchField } from "@/shared/ui/search-field";
import { toOptions } from "@/shared/ui/select";
import { FOCUS_RING, MUTED } from "@/shared/ui/styles";
import { can } from "@/shared/lib/access";
import { CANDIDATE_SOURCES } from "@/shared/api/recruitment";
import { showCandidate, useOpenCandidate } from "@/shared/lib/candidate-panel";
import { cn } from "@/shared/lib/cn";
import { initials, plural, toneOf } from "@/shared/lib/format";
import { ALL_STAGES, candidateHref, PROGRESS, ROUNDS, stageLabelOf } from "@/shared/lib/stages";
import type { Candidate } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { StageBadge } from "./badges";
import { noteOf } from "./candidate-note";
import { AssignDialog, SplitDialog } from "./dialogs/assign-dialog";

const PAGE_SIZE = 20;
/** Shorter lists need no search box. */
const SEARCH_FROM = 8;

interface CandidateListProps {
  candidates: Candidate[];
  stage: string;
  empty: string;
}

/** One plain cell. A dash when it is not known. */
const Fact = ({ text }: { text: string | null }) => <span className="block truncate">{text || "–"}</span>;

/** The people at one stage of a job. Everything about a person is in the panel that opens beside it. */
export function CandidateList({ candidates, stage, empty }: CandidateListProps) {
  const { data, me, openDialog } = useApp();
  const openId = useOpenCandidate();
  const [query, setQuery] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [progress, setProgress] = useState<string[]>([]);
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set<string>());

  if (!candidates.length) return <p className="pv-empty-list">{empty}</p>;

  const everyone = stage === ALL_STAGES;
  const assigning = (stage === "applied" || stage === "review") && can(me, "reviews.assign");
  const searchable = everyone || candidates.length > SEARCH_FROM;
  // only the choices that would narrow this list, so a tab where everyone is alike has none
  const statuses = PROGRESS.flatMap(({ value, label, test }) => {
    const count = candidates.filter((c) => test(data, c)).length;
    return progress.includes(value) || (count && count < candidates.length) ? [{ value, label: `${label} (${count})` }] : [];
  });
  const picked = PROGRESS.filter((p) => progress.includes(p.value));
  const found = candidates.filter(
    (c) =>
      (!sources.length || sources.includes(c.source)) &&
      (!picked.length || picked.some((p) => p.test(data, c))) &&
      [c.name, c.email, c.phone, c.city, c.degree].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  // only people who are still in the list count as chosen
  const chosen = found.filter((c) => selected.has(c.id));
  const toSplit = chosen.length ? chosen : found;

  /** Ticking anyone but the person who is open slides their panel away. */
  const select = (next: Set<string>) => {
    setSelected(next);
    if (openId && found.some((c) => c.id !== openId && next.has(c.id) !== selected.has(c.id))) showCandidate(null);
  };

  const columns: Column<Candidate>[] = [
    {
      id: "name",
      header: "Candidate",
      minWidth: 240,
      sortValue: (c) => c.name,
      cell: (c) => {
        const note = noteOf(data, me, c);
        return (
        <span className="flex items-center gap-3">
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
            {note ? <span className={cn("block truncate text-[13px]", MUTED)}>{note}</span> : null}
          </span>
        </span>
        );
      },
    },
    { id: "city", header: "City", width: 130, sortValue: (c) => c.city ?? "", title: (c) => c.city ?? undefined, cell: (c) => <Fact text={c.city} /> },
    {
      id: "experience",
      header: "Work experience",
      width: 150,
      sortValue: (c) => c.experience ?? -1,
      cell: (c) => <Fact text={c.experience === null ? null : plural(c.experience, "year")} />,
    },
    { id: "phone", header: "Number", width: 150, cell: (c) => <Fact text={c.phone} /> },
    { id: "degree", header: "Degree", minWidth: 200, sortValue: (c) => c.degree ?? "", title: (c) => c.degree ?? undefined, cell: (c) => <Fact text={c.degree} /> },
  ];
  if (everyone || stage === ROUNDS || stage === "closed") {
    columns.push({
      id: "stage",
      header: "Stage",
      width: 150,
      sortValue: stageLabelOf,
      cell: (c) => <StageBadge candidate={c} />,
    });
  }
  columns.push({
    id: "info",
    header: "",
    width: 92,
    cell: (c) => (
      <span className="flex justify-end">
        <Button
          aria-label={`Info about ${c.name}`}
          onClick={(event) => {
            event.stopPropagation();
            showCandidate(c.id);
          }}
        >
          Info
        </Button>
      </span>
    ),
  });
  const view = paginate(sortRows(found, columns, sort), page, PAGE_SIZE);

  return (
    <>
      {searchable || assigning || statuses.length ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {searchable ? (
            <SearchField
              value={query}
              onChange={setQuery}
              label="Search candidates"
              placeholder="Search name, email or city"
              className="min-w-[200px] flex-1 sm:max-w-[300px]"
            />
          ) : null}
          {statuses.length ? <FilterMenu label="Status" value={progress} onChange={setProgress} options={statuses} /> : null}
          {searchable ? (
            <FilterMenu label="Platform" value={sources} onChange={setSources} options={toOptions(CANDIDATE_SOURCES)} />
          ) : null}
          {assigning ? (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span aria-live="polite" className={cn("mr-1 text-[13.5px]", MUTED)}>
                {chosen.length ? `${chosen.length} selected` : "Select people to assign them"}
              </span>
              {chosen.length ? (
                <Button variant="primary" onClick={() => openDialog(<AssignDialog candidates={chosen} />)}>
                  Assign to one person
                </Button>
              ) : null}
              {toSplit.length > 1 ? (
                <Button onClick={() => openDialog(<SplitDialog candidates={toSplit} />)}>
                  {chosen.length ? "Split selected" : "Split all"}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <DataTable
        label="Candidates"
        columns={columns}
        rows={view.rows}
        getRowId={(c) => c.id}
        rowName={(c) => c.name}
        sort={sort}
        onSortChange={setSort}
        selected={assigning ? selected : undefined}
        onSelectedChange={assigning ? select : undefined}
        onRowClick={(c) => showCandidate(c.id)}
        activeRowId={openId}
        empty={<span className={MUTED}>No candidates match. Clear a filter to see more.</span>}
        footer={
          view.pages > 1 ? (
            <>
              <span>{plural(found.length, "candidate")}</span>
              <Pagination page={view.page} pages={view.pages} onPageChange={setPage} />
            </>
          ) : undefined
        }
      />
    </>
  );
}
